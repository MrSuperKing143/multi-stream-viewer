import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function IconFrame({
  children,
  viewBox = "0 0 24 24",
  ...props
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.9}
      viewBox={viewBox}
      {...props}
    >
      {children}
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M8 6.5v11l8.75-5.5L8 6.5Z" fill="currentColor" stroke="none" />
    </IconFrame>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <rect
        fill="currentColor"
        height="11"
        rx="1"
        stroke="none"
        width="3.25"
        x="7"
        y="6.5"
      />
      <rect
        fill="currentColor"
        height="11"
        rx="1"
        stroke="none"
        width="3.25"
        x="13.75"
        y="6.5"
      />
    </IconFrame>
  );
}

export function VolumeIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M5 15h3.25L13 18.5V5.5L8.25 9H5Z" />
      <path d="M16.25 9.25a4.1 4.1 0 0 1 0 5.5" />
      <path d="M18.75 7a7.2 7.2 0 0 1 0 10" />
    </IconFrame>
  );
}

export function MuteIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M5 15h3.25L13 18.5V5.5L8.25 9H5Z" />
      <path d="m16.25 9.25 4.5 5.5" />
      <path d="m20.75 9.25-4.5 5.5" />
    </IconFrame>
  );
}

export function ShowIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M2.75 12s3.4-5.75 9.25-5.75S21.25 12 21.25 12 17.85 17.75 12 17.75 2.75 12 2.75 12Z" />
      <circle cx="12" cy="12" fill="currentColor" r="2.15" stroke="none" />
    </IconFrame>
  );
}

export function HideIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M4 4l16 16" />
      <path d="M9.3 6.7A10.7 10.7 0 0 1 12 6.25c5.85 0 9.25 5.75 9.25 5.75a16.85 16.85 0 0 1-3.14 3.75" />
      <path d="M14.35 14.35A3.35 3.35 0 0 1 9.65 9.65" />
      <path d="M6.37 9.03A16.4 16.4 0 0 0 2.75 12s3.4 5.75 9.25 5.75a10.8 10.8 0 0 0 3.05-.43" />
    </IconFrame>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M20 5v5h-5" />
      <path d="M4 19v-5h5" />
      <path d="M18.2 9A7.5 7.5 0 0 0 6 6.4L4 10" />
      <path d="M5.8 15A7.5 7.5 0 0 0 18 17.6L20 14" />
    </IconFrame>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="m6.5 9 5.5 6 5.5-6" />
    </IconFrame>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="m9 6.5 6 5.5-6 5.5" />
    </IconFrame>
  );
}

export function CogIcon(props: IconProps) {
  return (
    <IconFrame {...props} strokeWidth={32} viewBox="0 0 512 512">
      <path d="M262.29,192.31a64,64,0,1,0,57.4,57.4A64.13,64.13,0,0,0,262.29,192.31ZM416.39,256a154.34,154.34,0,0,1-1.53,20.79l45.21,35.46A10.81,10.81,0,0,1,462.52,326l-42.77,74a10.81,10.81,0,0,1-13.14,4.59l-44.9-18.08a16.11,16.11,0,0,0-15.17,1.75A164.48,164.48,0,0,1,325,400.8a15.94,15.94,0,0,0-8.82,12.14l-6.73,47.89A11.08,11.08,0,0,1,298.77,470H213.23a11.11,11.11,0,0,1-10.69-8.87l-6.72-47.82a16.07,16.07,0,0,0-9-12.22,155.3,155.3,0,0,1-21.46-12.57,16,16,0,0,0-15.11-1.71l-44.89,18.07a10.81,10.81,0,0,1-13.14-4.58l-42.77-74a10.8,10.8,0,0,1,2.45-13.75l38.21-30a16.05,16.05,0,0,0,6-14.08c-.36-4.17-.58-8.33-.58-12.5s.21-8.27.58-12.35a16,16,0,0,0-6.07-13.94l-38.19-30A10.81,10.81,0,0,1,49.48,186l42.77-74a10.81,10.81,0,0,1,13.14-4.59l44.9,18.08a16.11,16.11,0,0,0,15.17-1.75A164.48,164.48,0,0,1,187,111.2a15.94,15.94,0,0,0,8.82-12.14l6.73-47.89A11.08,11.08,0,0,1,213.23,42h85.54a11.11,11.11,0,0,1,10.69,8.87l6.72,47.82a16.07,16.07,0,0,0,9,12.22,155.3,155.3,0,0,1,21.46,12.57,16,16,0,0,0,15.11,1.71l44.89-18.07a10.81,10.81,0,0,1,13.14,4.58l42.77,74a10.8,10.8,0,0,1-2.45,13.75l-38.21,30a16.05,16.05,0,0,0-6.05,14.08C416.17,247.67,416.39,251.83,416.39,256Z" />
    </IconFrame>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="m15 6.5-6 5.5 6 5.5" />
    </IconFrame>
  );
}

export function ChevronUpIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="m6.5 15 5.5-6 5.5 6" />
    </IconFrame>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="m7 7 10 10" />
      <path d="M17 7 7 17" />
    </IconFrame>
  );
}

export function SoloIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M4.5 14.5V12a7.5 7.5 0 0 1 15 0v2.5" />
      <rect height="6" rx="1.5" width="3.75" x="4.5" y="13.5" />
      <rect height="6" rx="1.5" width="3.75" x="15.75" y="13.5" />
    </IconFrame>
  );
}

export function GridLayoutIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M4 5h16v14H4zM12 5v14M4 12h16" />
    </IconFrame>
  );
}

export function FocusLayoutIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M4 5h16v14H4zM14.5 5v14M14.5 12H20" />
    </IconFrame>
  );
}

export function FreeLayoutIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M4 5h10v8H4zM14 10h6v9H9v-6" />
    </IconFrame>
  );
}
