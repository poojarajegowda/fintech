export default function FirmoraLogo({ dark = false }) {
  return (
    <span
      role="img"
      aria-label="Firmora"
      className={`inline-flex shrink-0 items-center gap-1.5 ${dark ? "text-white" : "text-[#101344]"}`}
    >
      <svg aria-hidden="true" viewBox="0 0 298 340" className="h-10 w-auto md:h-12" fill="currentColor">
        <path fill={dark ? "#d6caff" : "#3218ed"} d="M0 193V81L77 0H298L223 91C158 95 140 100 107 123Z" />
        <path fill={dark ? "#fff" : "#6972fa"} d="M0 210L125 128H263L201 210Z" />
        <path d="M0 210H90V263L0 340Z" />
      </svg>
      <svg aria-hidden="true" viewBox="103 15 301 63" className="hidden h-auto w-[122px] md:block" fill="currentColor">
        <path d="M103 16H144V28H117V41H143V53H117V76H103ZM150 33H163V76H150Z" />
        <circle cx="156.5" cy="22" r="7" fill={dark ? "#fff" : "#3218ed"} />
        <path d="M170 33H183V39Q188 30 198 32V45Q183 42 183 56V76H170Z
          M202 33H215V38C222 29 235 30 241 39C252 26 271 30 271 49V76H258V51C258 40 243 41 243 52V76H230V51C230 40 215 41 215 52V76H202Z
          M327 33H340V39Q345 30 355 32V45Q340 42 340 56V76H327Z" />
        <circle cx="299" cy="54.5" r="17.5" fill="none" stroke="currentColor" strokeWidth="12" />
        <path fillRule="evenodd" d="M391 33H404V76H391V71C378 85 356 76 356 54.5C356 34 378 24 391 38ZM391 54.5A11 11 0 1 0 369 54.5A11 11 0 1 0 391 54.5Z" />
      </svg>
    </span>
  );
}
