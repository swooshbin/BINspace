const S = (children) => (props) => (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    {children}
  </svg>
);

export const IconMenu = S(
  <>
    <line x1="4" y1="7" x2="20" y2="7" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <line x1="4" y1="17" x2="20" y2="17" />
  </>
);

export const IconSearch = S(
  <>
    <circle cx="11" cy="11" r="7" />
    <line x1="16.5" y1="16.5" x2="21" y2="21" />
  </>
);

export const IconUpload = S(
  <>
    <path d="M12 16V4" />
    <path d="m7 9 5-5 5 5" />
    <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </>
);

export const IconHome = S(
  <>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5" />
  </>
);

export const IconVideo = S(
  <>
    <rect x="2.5" y="4.5" width="19" height="15" rx="3.2" />
    <polygon points="10,9 15.5,12 10,15" fill="currentColor" stroke="none" />
  </>
);

export const IconImage = S(
  <>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="9" cy="9.5" r="1.6" />
    <path d="m21 15.5-5-5L7 19.5" />
  </>
);

export const IconSparkles = S(
  <>
    <path d="M12 3 13.8 8.2 19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    <path d="M19 3v3M17.5 4.5h3M5 17v2.5M3.75 18.25h2.5" />
  </>
);

export const IconExpand = S(
  <>
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  </>
);

export const IconArrowRight = S(
  <>
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </>
);

export const IconFolder = S(
  <path d="M3 7a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
);

export const IconPlus = S(
  <>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </>
);

export const IconTrash = S(
  <>
    <path d="M4 7h16" />
    <path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" />
    <path d="M6.5 7 7.4 19a2 2 0 0 0 2 1.85h5.2a2 2 0 0 0 2-1.85L17.5 7" />
  </>
);

export const IconEdit = S(
  <>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </>
);

export const IconDownload = S(
  <>
    <path d="M12 4v11" />
    <path d="m7.5 11.5 4.5 4.5 4.5-4.5" />
    <path d="M4 19h16" />
  </>
);

export const IconLink = S(
  <>
    <path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11.2 4.7" />
    <path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07l1.6-1.6" />
  </>
);

export const IconClose = S(
  <>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </>
);

export const IconMore = (props) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" {...props}>
    <circle cx="12" cy="5.5" r="1.6" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="12" cy="18.5" r="1.6" />
  </svg>
);

export const IconPlay = (props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M8.5 5.6c0-1.15 1.25-1.85 2.24-1.26l9.6 5.75c.96.57.96 1.95 0 2.52l-9.6 5.75c-.99.6-2.24-.11-2.24-1.26z" />
  </svg>
);

export const IconCloud = S(
  <path d="M17.5 19H7a4.5 4.5 0 0 1-.4-8.98A5.5 5.5 0 0 1 17.2 8.7 4 4 0 0 1 17.5 19Z" />
);

export const IconSun = S(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2 12h2.2M19.8 12H22M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56" />
  </>
);

export const IconMoon = S(
  <path d="M20.2 14.4A8.5 8.5 0 1 1 9.6 3.8a6.8 6.8 0 0 0 10.6 10.6Z" />
);

export const IconBack = S(
  <>
    <path d="M19 12H5" />
    <path d="m11 6-6 6 6 6" />
  </>
);

export const IconStar = ({ filled = false, ...props }) => (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...props}
  >
    <path d="M12 3.2 14.8 8.9l6.3.9-4.55 4.43 1.08 6.27L12 17.55 6.37 20.5l1.08-6.27L2.9 9.8l6.3-.9z" />
  </svg>
);

export const IconInbox = S(
  <>
    <path d="M4 13V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7" />
    <path d="M3 13h5l2 3h4l2-3h5v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </>
);

export const IconCheck = S(<path d="m5 12.5 4.5 4.5L19 7.5" />);

export const IconShield = S(
  <>
    <path d="M12 3 5 6v5.5c0 4.5 3 8.1 7 9.5 4-1.4 7-5 7-9.5V6z" />
    <path d="m9.2 12 2 2 3.8-4" />
  </>
);

export const IconDoc = S(
  <>
    <path d="M6.5 3.5h7.2L18.5 8.3V19a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5Z" />
    <path d="M13.5 3.5V8.5h5" />
    <line x1="8.5" y1="12.2" x2="15.5" y2="12.2" />
    <line x1="8.5" y1="15.8" x2="13.5" y2="15.8" />
  </>
);

export const IconCopy = S(
  <>
    <rect x="9" y="9" width="11" height="11" rx="2.2" />
    <path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" />
  </>
);

export const IconList = S(
  <>
    <line x1="8" y1="6.5" x2="20" y2="6.5" />
    <line x1="8" y1="12" x2="20" y2="12" />
    <line x1="8" y1="17.5" x2="16" y2="17.5" />
    <circle cx="4.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="17.5" r="1" fill="currentColor" stroke="none" />
  </>
);

export const IconEye = S(
  <>
    <path d="M2.2 12s3.5-6.5 9.8-6.5S21.8 12 21.8 12s-3.5 6.5-9.8 6.5S2.2 12 2.2 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </>
);

export const Logo = ({ size = 28, className = '' }) => (
  <img
    className={`brand-logo ${className}`.trim()}
    src="./logo.png?v=2"
    alt="IF Creative"
    width={size}
    height={size}
    draggable="false"
  />
);
