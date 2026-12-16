export default function FirmoraLogo({ dark = false, sidebar = false }) {
  const accent = dark ? "#9185ff" : "#3218ed";
  const mark = (
    <g>
      <path fill={accent} d="M0 66V17Q0 0 17 0H68L84 15V25H41Z" />
      <path d="M0 73L42 31H84L67 54H42V78L32 90H4Q0 90 0 86Z" />
    </g>
  );
  return (
    <>
    {sidebar && <svg role="img" aria-label="Firmora" viewBox="0 0 85 91" className="h-9 w-9 sm:hidden" fill="white">{mark}</svg>}
    <svg
      role="img"
      aria-label="Firmora"
      viewBox="0 0 405 91"
      className={sidebar ? "hidden h-auto w-40 sm:block" : "h-auto w-40 max-w-full"}
      fill={dark ? "#fff" : "#101538"}
    >
      {mark}
      <g>
        <path d="M103 16H144V28H117V41H143V53H117V76H103ZM150 33H163V76H150Z" />
        <circle cx="156.5" cy="22" r="7" fill={accent} />
        <path d="M170 33H183V39Q188 30 198 32V45Q183 42 183 56V76H170Z
          M202 33H215V38C222 29 235 30 241 39C252 26 271 30 271 49V76H258V51C258 40 243 41 243 52V76H230V51C230 40 215 41 215 52V76H202Z
          M327 33H340V39Q345 30 355 32V45Q340 42 340 56V76H327Z" />
        <circle cx="299" cy="54.5" r="17.5" fill="none" stroke={dark ? "#fff" : "#101538"} strokeWidth="12" />
        <path fillRule="evenodd" d="M391 33H404V76H391V71C378 85 356 76 356 54.5C356 34 378 24 391 38ZM391 54.5A11 11 0 1 0 369 54.5A11 11 0 1 0 391 54.5Z" />
      </g>
    </svg>
    </>
  );
}
