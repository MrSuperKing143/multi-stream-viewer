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

export function ChevronRightIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="m9 6.5 6 5.5-6 5.5" />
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

export function FocusIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M4 5h16v14H4zM14.5 5v14M14.5 12H20" />
    </IconFrame>
  );
}

export function DragIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth={2.75} />
    </IconFrame>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <IconFrame {...props}>
      <path d="M4 5h16v11.5h-8.5L7 20.5v-4H4Z" />
    </IconFrame>
  );
}
