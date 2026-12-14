import { createHash, randomUUID } from "node:crypto";
import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import pool from "../config/db.js";
import { getS3 } from "../config/s3.js";

const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED = new Map([
  ["application/pdf", ".pdf"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"],
  ["image/jpeg", ".jpg"], ["image/png", ".png"],
]);
const CATEGORIES = ["Notices", "Orders", "Submissions", "Financial Documents", "Power of Attorney", "Client Correspondence", "Additional Information", "Others"];
const id = (v) => Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null;
const clean = (v, max = 180) => typeof v === "string" ? v.trim().slice(0, max) : "";
const admin = (org) => ["owner", "admin"].includes(org.role);
const dbFail = (error, res, op) => {
  if (error.code === "S3_NOT_CONFIGURED") return res.status(503).json({ message: "Document storage is not configured. Set AWS_REGION and S3_BUCKET." });
  console.error(`${op} failed:`, error.message);
  return res.status(500).json({ message: "Unable to complete this document request right now." });
};

const documentAccess = async (db, org, documentId, { includeArchived = false } = {}) => {
  const [rows] = await db.query(
    `SELECT d.*, c.created_by_user_id, c.assigned_to_user_id,
       EXISTS(SELECT 1 FROM case_assignments ca WHERE ca.organization_id=d.organization_id AND ca.case_id=d.case_id AND ca.user_id=? AND ca.is_active=1) AS is_assigned
     FROM documents d JOIN cases c ON c.organization_id=d.organization_id AND c.id=d.case_id
     WHERE d.organization_id=? AND d.id=? ${includeArchived ? "" : "AND d.status='ACTIVE'"} LIMIT 1`,
    [org.userId, org.id, documentId],
  );
  const doc = rows[0];
  if (!doc) return null;
  const canView = admin(org) || String(doc.created_by_user_id) === String(org.userId) || String(doc.assigned_to_user_id) === String(org.userId) || Boolean(doc.is_assigned);
  return canView ? doc : false;
};
const canManage = (org, doc) => admin(org) || String(doc.created_by_user_id) === String(org.userId) || String(doc.assigned_to_user_id) === String(org.userId) || Boolean(doc.is_assigned);
const log = (db, orgId, documentId, versionId, action, userId) => db.query(
  `INSERT INTO document_activity_logs(organization_id,document_id,version_id,action,performed_by) VALUES(?,?,?,?,?)`,
  [orgId, documentId, versionId || null, action, userId],
);
const safeFilename = (name) => clean(name, 255).replace(/[\\/\r\n\0]/g, "_") || "document";
const signedPut = async (Key, ContentType, ContentLength, metadata) => {
  const { client, bucket } = getS3();
  const command = new PutObjectCommand({ Bucket: bucket, Key, ContentType, ContentLength, Metadata: metadata, ServerSideEncryption: process.env.S3_KMS_KEY_ID ? "aws:kms" : "AES256", ...(process.env.S3_KMS_KEY_ID ? { SSEKMSKeyId: process.env.S3_KMS_KEY_ID } : {}) });
  return getSignedUrl(client, command, { expiresIn: 300 });
};

export const initiateUpload = async (req, res) => {
  const org = req.clientOrganization;
  const caseId = id(req.body?.case_id);
  const fileName = safeFilename(req.body?.filename);
  const mimeType = clean(req.body?.mime_type, 120).toLowerCase();
  const fileSize = Number(req.body?.file_size);
  const category = clean(req.body?.category, 100);
  const documentId = req.params.id ? id(req.params.id) : null;
  const versionNotes = clean(req.body?.version_notes, 1000) || null;
  if (!caseId || !fileName || !ALLOWED.has(mimeType) || !Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > MAX_BYTES || !CATEGORIES.includes(category)) {
    return res.status(400).json({ message: "Provide a case, supported file, valid category and a file up to 25 MB." });
  }
  let db; let started = false;
  try {
    db = await pool.getConnection(); await db.beginTransaction(); started = true;
    const [cases] = await db.query(
      `SELECT c.id,c.client_id,c.created_by_user_id,c.assigned_to_user_id,
       EXISTS(SELECT 1 FROM case_assignments ca WHERE ca.organization_id=c.organization_id AND ca.case_id=c.id AND ca.user_id=? AND ca.is_active=1) is_assigned
       FROM cases c WHERE c.organization_id=? AND c.id=? AND c.status<>'ARCHIVED' FOR UPDATE`, [org.userId, org.id, caseId],
    );
    const currentCase = cases[0];
    if (!currentCase) { await db.rollback(); started = false; return res.status(404).json({ message: "Case not found." }); }
    if (!admin(org) && String(currentCase.created_by_user_id) !== String(org.userId) && String(currentCase.assigned_to_user_id) !== String(org.userId) && !currentCase.is_assigned) {
      await db.rollback(); started = false; return res.status(403).json({ message: "You do not have access to upload documents for this case." });
    }
    let targetDocId = documentId;
    let versionNumber = 1;
    let displayName = clean(req.body?.document_name || fileName.replace(/\.[^.]+$/, ""), 180);
    if (documentId) {
      const existing = await documentAccess(db, org, documentId, { includeArchived: true });
      if (!existing || existing === false) { await db.rollback(); started = false; return res.status(404).json({ message: "Document not found." }); }
      if (!canManage(org, existing) || String(existing.case_id) !== String(caseId) || existing.status !== "ACTIVE") { await db.rollback(); started = false; return res.status(403).json({ message: "You cannot add a version to this document." }); }
      const [[current]] = await db.query("SELECT COALESCE(MAX(version_number),0) latest FROM document_versions WHERE organization_id=? AND document_id=?", [org.id, documentId]);
      versionNumber = Number(current.latest) + 1;
      displayName = existing.document_name;
    }
    const hearingId = req.body?.hearing_id ? id(req.body.hearing_id) : null;
    const taskId = req.body?.task_id ? id(req.body.task_id) : null;
    if (req.body?.hearing_id && !hearingId || req.body?.task_id && !taskId) { await db.rollback(); started = false; return res.status(400).json({ message: "Related hearing or task is invalid." }); }
    if (hearingId) { const [h] = await db.query("SELECT id FROM hearings WHERE organization_id=? AND case_id=? AND id=?", [org.id, caseId, hearingId]); if (!h.length) { await db.rollback(); started = false; return res.status(400).json({ message: "Select a hearing associated with this case." }); } }
    if (taskId) { const [t] = await db.query("SELECT id FROM tasks WHERE organization_id=? AND case_id=? AND id=?", [org.id, caseId, taskId]); if (!t.length) { await db.rollback(); started = false; return res.status(400).json({ message: "Select a task associated with this case." }); } }
    if (!targetDocId) {
      const [cat] = await db.query("SELECT id FROM document_categories WHERE organization_id=? AND category_name=? AND is_active=1 LIMIT 1", [org.id, category]);
      if (!cat.length) { await db.rollback(); started = false; return res.status(400).json({ message: "Document category is unavailable. Apply the document schema and category seeds first." }); }
      const [created] = await db.query(
        `INSERT INTO documents(organization_id,case_id,hearing_id,task_id,category_id,document_name,description,document_date,status,created_by)
         VALUES(?,?,?,?,?,?,?,?, 'ACTIVE',?)`,
        [org.id, caseId, hearingId, taskId, cat[0].id, displayName, clean(req.body?.description, 2000) || null, req.body?.document_date || null, org.userId],
      );
      targetDocId = created.insertId;
    }
    const key = `organizations/${org.id}/clients/${currentCase.client_id}/cases/${caseId}/documents/${targetDocId}/v${versionNumber}/${randomUUID()}${ALLOWED.get(mimeType)}`;
    const [inserted] = await db.query(
      `INSERT INTO document_versions(organization_id,document_id,version_number,original_filename,s3_object_key,file_size,mime_type,upload_status,version_notes,uploaded_by)
       VALUES(?,?,?,?,?,?,?,'PENDING',?,?)`,
      [org.id, targetDocId, versionNumber, fileName, key, fileSize, mimeType, versionNotes, org.userId],
    );
    await log(db, org.id, targetDocId, inserted.insertId, versionNumber === 1 ? "UPLOAD_STARTED" : "VERSION_UPLOAD_STARTED", org.userId);
    const putUrl = await signedPut(key, mimeType, fileSize, { "document-id": String(targetDocId), "version-id": String(inserted.insertId) });
    await db.commit(); started = false;
    return res.status(201).json({ data: { document_id: targetDocId, version_id: inserted.insertId, version_number: versionNumber, upload_url: putUrl, required_headers: { "Content-Type": mimeType, "x-amz-meta-document-id": String(targetDocId), "x-amz-meta-version-id": String(inserted.insertId) }, expires_in: 300 } });
  } catch (error) { if (started) await db.rollback(); return dbFail(error, res, "Initiate document upload"); }
  finally { db?.release(); }
};

const validateMagic = (mime, bytes) => {
  if (mime === "application/pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  if (mime === "image/png") return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime.endsWith("wordprocessingml.document") || mime.endsWith("spreadsheetml.sheet")) return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  return false;
};
export const confirmUpload = async (req, res) => {
  const org = req.clientOrganization; const documentId = id(req.params.id); const versionId = id(req.body?.version_id);
  if (!documentId || !versionId) return res.status(400).json({ message: "Document and version are required." });
  try {
    const doc = await documentAccess(pool, org, documentId, { includeArchived: true });
    if (!doc || doc === false) return res.status(404).json({ message: "Document not found." });
    const [versions] = await pool.query("SELECT * FROM document_versions WHERE organization_id=? AND document_id=? AND id=? LIMIT 1", [org.id, documentId, versionId]);
    const version = versions[0]; if (!version || !["PENDING","PROCESSING"].includes(version.upload_status)) return res.status(404).json({ message: "Pending upload not found." });
    if (String(version.uploaded_by) !== String(org.userId)) return res.status(403).json({ message: "Only the user who started this upload can confirm it." });
    const { client, bucket } = getS3();
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: version.s3_object_key }));
    if (Number(head.ContentLength) !== Number(version.file_size) || head.ContentType !== version.mime_type || head.Metadata?.["document-id"] !== String(documentId) || head.Metadata?.["version-id"] !== String(versionId)) {
      await pool.query("UPDATE document_versions SET upload_status='FAILED' WHERE organization_id=? AND id=?", [org.id, versionId]);
      return res.status(400).json({ message: "Uploaded file metadata did not match the requested upload." });
    }
    const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: version.s3_object_key }));
    const chunks = []; let received = 0; for await (const chunk of object.Body) { const bytes=Buffer.from(chunk); received+=bytes.length; if(received>MAX_BYTES)break; chunks.push(bytes); }
    const fileBytes=Buffer.concat(chunks);
    if (received !== Number(version.file_size) || !validateMagic(version.mime_type, fileBytes)) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: version.s3_object_key }));
      await pool.query("UPDATE document_versions SET upload_status='FAILED' WHERE organization_id=? AND id=?", [org.id, versionId]);
      return res.status(400).json({ message: "The uploaded file size or contents do not match the selected file type." });
    }
    const scannerUrl=process.env.DOCUMENT_MALWARE_SCAN_URL;
    if(process.env.NODE_ENV==="production"&&!scannerUrl){await pool.query("UPDATE document_versions SET upload_status='PROCESSING' WHERE organization_id=? AND id=?",[org.id,versionId]);return res.status(503).json({message:"A malware scanning service must be configured before documents can be made available."});}
    if(scannerUrl){
      try{
        await pool.query("UPDATE document_versions SET upload_status='PROCESSING' WHERE organization_id=? AND id=?",[org.id,versionId]);
        const headers={"Content-Type":"application/octet-stream","X-Document-Mime-Type":version.mime_type};if(process.env.DOCUMENT_MALWARE_SCAN_TOKEN)headers.Authorization=`Bearer ${process.env.DOCUMENT_MALWARE_SCAN_TOKEN}`;
        const scanResponse=await fetch(scannerUrl,{method:"POST",headers,body:fileBytes,signal:AbortSignal.timeout(30000)});
        const result=await scanResponse.json().catch(()=>null);
        if(!scanResponse.ok||typeof result?.clean!=="boolean")throw new Error("The malware scanner returned an invalid response.");
        if(!result.clean){await client.send(new DeleteObjectCommand({Bucket:bucket,Key:version.s3_object_key}));await pool.query("UPDATE document_versions SET upload_status='FAILED' WHERE organization_id=? AND id=?",[org.id,versionId]);return res.status(400).json({message:"The uploaded file did not pass the malware scan."});}
      }catch(error){await pool.query("UPDATE document_versions SET upload_status='PROCESSING' WHERE organization_id=? AND id=?",[org.id,versionId]);return res.status(503).json({message:"The file is awaiting malware scan completion. Retry confirmation after the scanner is available."});}
    }
    let db; let started = false;
    try {
      db = await pool.getConnection(); await db.beginTransaction(); started = true;
      await db.query("UPDATE document_versions SET upload_status='AVAILABLE',checksum=? WHERE organization_id=? AND document_id=? AND id=? AND upload_status IN ('PENDING','PROCESSING')", [createHash("sha256").update(fileBytes).digest("hex"), org.id, documentId, versionId]);
      await db.query("UPDATE documents SET current_version_id=?,hearing_id=COALESCE(?,hearing_id),task_id=COALESCE(?,task_id),updated_at=UTC_TIMESTAMP() WHERE organization_id=? AND id=?", [versionId, req.body?.hearing_id ? id(req.body.hearing_id) : null, req.body?.task_id ? id(req.body.task_id) : null, org.id, documentId]);
      await log(db, org.id, documentId, versionId, "UPLOADED", org.userId); await db.commit(); started = false;
    } catch (error) { if (started) await db.rollback(); throw error; } finally { db?.release(); }
    return res.json({ message: "Document upload confirmed.", data: { document_id: documentId, version_id: versionId, status: "AVAILABLE" } });
  } catch (error) { return dbFail(error, res, "Confirm document upload"); }
};

const selectDocuments = `SELECT d.id,d.organization_id,d.case_id,d.hearing_id,d.task_id,d.document_name,d.description,d.document_date,d.status,d.created_at,d.updated_at,
 c.case_number,c.case_title,cl.client_name,dc.category_name,
 v.id current_version_id,v.version_number,v.original_filename,v.file_size,v.mime_type,v.upload_status,v.uploaded_at,
 u.first_name uploader_first_name,u.last_name uploader_last_name
 FROM documents d JOIN cases c ON c.organization_id=d.organization_id AND c.id=d.case_id
 JOIN clients cl ON cl.organization_id=c.organization_id AND cl.id=c.client_id
 JOIN document_categories dc ON dc.organization_id=d.organization_id AND dc.id=d.category_id
 LEFT JOIN document_versions v ON v.organization_id=d.organization_id AND v.id=d.current_version_id
 LEFT JOIN \`user\` u ON u.id=v.uploaded_by`;
const rowFormat = (row) => ({ ...row, file_size: Number(row.file_size || 0), uploader_name: [row.uploader_first_name,row.uploader_last_name].filter(Boolean).join(" ") || "Team member" });
export const listDocuments = async (req, res, forcedCaseId = null) => {
  const org = req.clientOrganization; const search = clean(req.query.search, 120); const status = req.query.status === "ARCHIVED" ? "ARCHIVED" : "ACTIVE";
  const where = ["d.organization_id=?", "d.status=?", "v.upload_status='AVAILABLE'"]; const values = [org.id, status];
  if (!admin(org)) { where.push("(c.created_by_user_id=? OR c.assigned_to_user_id=? OR EXISTS(SELECT 1 FROM case_assignments ca WHERE ca.organization_id=c.organization_id AND ca.case_id=c.id AND ca.user_id=? AND ca.is_active=1))"); values.push(org.userId,org.userId,org.userId); }
  const filters = { ...req.query, ...(forcedCaseId ? { case_id: forcedCaseId } : {}) };
  for (const [param,col] of [["case_id","d.case_id"],["category","dc.category_name"],["client_id","c.client_id"],["uploaded_by","v.uploaded_by"]]) if (filters[param]) { where.push(`${col}=?`); values.push(filters[param]); }
  if (filters.file_type) { where.push("v.mime_type=?"); values.push(clean(filters.file_type,120)); }
  if (filters.from) { where.push("v.uploaded_at>=?"); values.push(filters.from); }
  if (filters.to) { where.push("v.uploaded_at<DATE_ADD(?,INTERVAL 1 DAY)"); values.push(filters.to); }
  if (search) { where.push("(d.document_name LIKE ? OR v.original_filename LIKE ? OR c.case_number LIKE ? OR cl.client_name LIKE ?)"); const like = `%${search.replace(/[\\%_]/g,"\\$&")}%`; values.push(like,like,like,like); }
  try { const [rows] = await pool.query(`${selectDocuments} WHERE ${where.join(" AND ")} ORDER BY d.updated_at DESC,d.id DESC LIMIT 200`, values); return res.json({ data: rows.map(rowFormat), categories: CATEGORIES, limit: 200 }); }
  catch (error) { return dbFail(error,res,"List documents"); }
};
export const listCaseDocuments = (req, res) => {
  return listDocuments(req, res, req.params.id);
};
export const getDocument = async (req,res) => {
  const docId=id(req.params.id); if(!docId) return res.status(400).json({message:"Document id is invalid."});
  try { const access=await documentAccess(pool,req.clientOrganization,docId,{includeArchived:true}); if(!access||access===false)return res.status(404).json({message:"Document not found."});
    const [rows]=await pool.query(`${selectDocuments} WHERE d.organization_id=? AND d.id=? LIMIT 1`,[req.clientOrganization.id,docId]); return res.json({data:rowFormat(rows[0])});
  } catch(error){return dbFail(error,res,"Get document");}
};
export const createDownloadUrl = async(req,res)=>{
  const org=req.clientOrganization;const docId=id(req.params.id);const versionId=req.query.version_id?id(req.query.version_id):null;
  if(!docId)return res.status(400).json({message:"Document id is invalid."});
  try{const doc=await documentAccess(pool,org,docId,{includeArchived:true});if(!doc||doc===false)return res.status(404).json({message:"Document not found."});
    const [rows]=await pool.query("SELECT * FROM document_versions WHERE organization_id=? AND document_id=? AND id=IFNULL(?,?) AND upload_status='AVAILABLE' LIMIT 1",[org.id,docId,versionId,doc.current_version_id]); const version=rows[0];if(!version)return res.status(404).json({message:"Available document version not found."});
    const {client,bucket}=getS3();const inline=req.query.disposition==="inline"&&["application/pdf","image/jpeg","image/png"].includes(version.mime_type);
    const command=new GetObjectCommand({Bucket:bucket,Key:version.s3_object_key,ResponseContentDisposition:`${inline?"inline":"attachment"}; filename="${safeFilename(version.original_filename)}"`,ResponseContentType:version.mime_type});
    const url=await getSignedUrl(client,command,{expiresIn:120});await log(pool,org.id,docId,version.id,"DOWNLOADED",org.userId);return res.json({data:{url,expires_in:120,version_id:version.id}});
  }catch(error){return dbFail(error,res,"Create document download URL");}
};
export const getDocumentVersions=async(req,res)=>{const docId=id(req.params.id);if(!docId)return res.status(400).json({message:"Document id is invalid."});try{const doc=await documentAccess(pool,req.clientOrganization,docId,{includeArchived:true});if(!doc||doc===false)return res.status(404).json({message:"Document not found."});const [rows]=await pool.query("SELECT v.id,v.version_number,v.original_filename,v.file_size,v.mime_type,v.upload_status,v.version_notes,v.uploaded_at,u.first_name,u.last_name FROM document_versions v JOIN \`user\` u ON u.id=v.uploaded_by WHERE v.organization_id=? AND v.document_id=? ORDER BY v.version_number DESC",[req.clientOrganization.id,docId]);return res.json({data:rows.map(row=>({...row,file_size:Number(row.file_size),uploaded_by:[row.first_name,row.last_name].filter(Boolean).join(" ")}))});}catch(error){return dbFail(error,res,"List document versions");}};
export const updateDocument=async(req,res)=>{const org=req.clientOrganization;const docId=id(req.params.id);const name=clean(req.body?.document_name,180);if(!docId||!name)return res.status(400).json({message:"Enter a document name up to 180 characters."});let db;try{db=await pool.getConnection();await db.beginTransaction();const doc=await documentAccess(db,org,docId,{includeArchived:true});if(!doc||doc===false){await db.rollback();return res.status(404).json({message:"Document not found."});}if(!canManage(org,doc)){await db.rollback();return res.status(403).json({message:"You cannot edit this document."});}const previous=doc.document_name;await db.query("UPDATE documents SET document_name=?,description=?,document_date=?,updated_at=UTC_TIMESTAMP() WHERE organization_id=? AND id=?",[name,clean(req.body?.description,2000)||null,req.body?.document_date||null,org.id,docId]);if(previous!==name)await log(db,org.id,docId,doc.current_version_id,"RENAMED",org.userId);await db.commit();return res.json({message:"Document details updated."});}catch(error){if(db)await db.rollback();return dbFail(error,res,"Update document details");}finally{db?.release();}};
const changeArchive=async(req,res,status,action)=>{const org=req.clientOrganization;const docId=id(req.params.id);if(!docId)return res.status(400).json({message:"Document id is invalid."});let db;try{db=await pool.getConnection();await db.beginTransaction();const doc=await documentAccess(db,org,docId,{includeArchived:true});if(!doc||doc===false){await db.rollback();return res.status(404).json({message:"Document not found."});}if(!canManage(org,doc)){await db.rollback();return res.status(403).json({message:"You cannot change this document."});}await db.query("UPDATE documents SET status=?,updated_at=UTC_TIMESTAMP() WHERE organization_id=? AND id=?",[status,org.id,docId]);await log(db,org.id,docId,doc.current_version_id,action,org.userId);await db.commit();return res.json({message:status==="ARCHIVED"?"Document archived.":"Document restored."});}catch(error){if(db)await db.rollback();return dbFail(error,res,action);}finally{db?.release();}};
export const archiveDocument=(req,res)=>changeArchive(req,res,"ARCHIVED","ARCHIVED");
export const restoreDocument=(req,res)=>changeArchive(req,res,"ACTIVE","RESTORED");
export const getDocumentActivity=async(req,res)=>{const docId=id(req.params.id);if(!docId)return res.status(400).json({message:"Document id is invalid."});try{const doc=await documentAccess(pool,req.clientOrganization,docId,{includeArchived:true});if(!doc||doc===false)return res.status(404).json({message:"Document not found."});const [rows]=await pool.query("SELECT a.id,a.action,a.created_at,u.first_name,u.last_name,v.version_number FROM document_activity_logs a JOIN \`user\` u ON u.id=a.performed_by LEFT JOIN document_versions v ON v.organization_id=a.organization_id AND v.id=a.version_id WHERE a.organization_id=? AND a.document_id=? ORDER BY a.created_at DESC,a.id DESC",[req.clientOrganization.id,docId]);return res.json({data:rows.map(r=>({...r,performed_by:[r.first_name,r.last_name].filter(Boolean).join(" ")}))});}catch(error){return dbFail(error,res,"Get document activity");}};

export const cleanupAbandonedUploads=async()=>{
  const [pending]=await pool.query("SELECT id,s3_object_key FROM document_versions WHERE upload_status IN ('PENDING','PROCESSING') AND uploaded_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 24 HOUR) ORDER BY uploaded_at LIMIT 100");
  if(!pending.length)return;
  const {client,bucket}=getS3();
  for(const version of pending){
    try{await client.send(new DeleteObjectCommand({Bucket:bucket,Key:version.s3_object_key}));await pool.query("UPDATE document_versions SET upload_status='FAILED' WHERE id=? AND upload_status='PENDING'",[version.id]);}
    catch(error){console.error("Cleanup abandoned document upload failed:",error.message);}
  }
};
