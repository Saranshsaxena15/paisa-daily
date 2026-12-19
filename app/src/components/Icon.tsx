import React from 'react';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

export type IconName =
  | 'home'
  | 'calendar'
  | 'chart'
  | 'user'
  | 'plus'
  | 'back'
  | 'chevron'
  | 'chevronLeft'
  | 'trash'
  | 'pin'
  | 'clock'
  | 'bell'
  | 'message'
  | 'check'
  | 'x'
  | 'edit'
  | 'sun'
  | 'moon'
  | 'wallet'
  | 'up'
  | 'down'
  | 'logout'
  | 'phone'
  | 'shield'
  | 'zap'
  | 'target'
  | 'delete'
  | 'piggy'
  | 'search'
  | 'bank'
  | 'refresh'
  | 'scale';

interface Props {
  name: IconName;
  size?: number;
  color?: string;
  stroke?: number;
}

/** Feather-style line icons drawn with react-native-svg. */
export function Icon({ name, size = 22, color = '#fff', stroke = 2 }: Props) {
  const p = { stroke: color, strokeWidth: stroke, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {render(name, p)}
    </Svg>
  );
}

function render(name: IconName, p: Record<string, unknown>) {
  switch (name) {
    case 'home':
      return (
        <>
          <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" {...p} />
        </>
      );
    case 'calendar':
      return (
        <>
          <Rect x="3" y="4.5" width="18" height="16.5" rx="3" {...p} />
          <Line x1="16" y1="2.5" x2="16" y2="6.5" {...p} />
          <Line x1="8" y1="2.5" x2="8" y2="6.5" {...p} />
          <Line x1="3" y1="10" x2="21" y2="10" {...p} />
        </>
      );
    case 'chart':
      return (
        <>
          <Line x1="6" y1="20" x2="6" y2="13" {...p} />
          <Line x1="12" y1="20" x2="12" y2="5" {...p} />
          <Line x1="18" y1="20" x2="18" y2="10" {...p} />
        </>
      );
    case 'user':
      return (
        <>
          <Circle cx="12" cy="8" r="4" {...p} />
          <Path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" {...p} />
        </>
      );
    case 'plus':
      return (
        <>
          <Line x1="12" y1="5" x2="12" y2="19" {...p} />
          <Line x1="5" y1="12" x2="19" y2="12" {...p} />
        </>
      );
    case 'back':
      return (
        <>
          <Line x1="19" y1="12" x2="5" y2="12" {...p} />
          <Polyline points="12 19 5 12 12 5" {...p} />
        </>
      );
    case 'chevron':
      return <Polyline points="9 18 15 12 9 6" {...p} />;
    case 'chevronLeft':
      return <Polyline points="15 18 9 12 15 6" {...p} />;
    case 'trash':
      return (
        <>
          <Polyline points="3 6 5 6 21 6" {...p} />
          <Path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" {...p} />
        </>
      );
    case 'pin':
      return (
        <>
          <Path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" {...p} />
          <Circle cx="12" cy="10" r="3" {...p} />
        </>
      );
    case 'clock':
      return (
        <>
          <Circle cx="12" cy="12" r="9" {...p} />
          <Polyline points="12 7 12 12 15 14" {...p} />
        </>
      );
    case 'bell':
      return (
        <>
          <Path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" {...p} />
          <Path d="M13.7 21a2 2 0 0 1-3.4 0" {...p} />
        </>
      );
    case 'message':
      return <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" {...p} />;
    case 'check':
      return <Polyline points="20 6 9 17 4 12" {...p} />;
    case 'x':
      return (
        <>
          <Line x1="18" y1="6" x2="6" y2="18" {...p} />
          <Line x1="6" y1="6" x2="18" y2="18" {...p} />
        </>
      );
    case 'edit':
      return (
        <>
          <Path d="M12 20h9" {...p} />
          <Path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" {...p} />
        </>
      );
    case 'sun':
      return (
        <>
          <Circle cx="12" cy="12" r="4.5" {...p} />
          <Path d="M12 1.5v2M12 20.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1.5 12h2M20.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" {...p} />
        </>
      );
    case 'moon':
      return <Path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" {...p} />;
    case 'wallet':
      return (
        <>
          <Rect x="2.5" y="6" width="19" height="14" rx="3" {...p} />
          <Path d="M16 13h2M2.5 10h19M6 6V5a2 2 0 0 1 2-2h9" {...p} />
        </>
      );
    case 'up':
      return (
        <>
          <Polyline points="23 6 13.5 15.5 8.5 10.5 1 18" {...p} />
          <Polyline points="17 6 23 6 23 12" {...p} />
        </>
      );
    case 'down':
      return (
        <>
          <Polyline points="23 18 13.5 8.5 8.5 13.5 1 6" {...p} />
          <Polyline points="17 18 23 18 23 12" {...p} />
        </>
      );
    case 'logout':
      return (
        <>
          <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" {...p} />
          <Polyline points="16 17 21 12 16 7" {...p} />
          <Line x1="21" y1="12" x2="9" y2="12" {...p} />
        </>
      );
    case 'phone':
      return (
        <>
          <Rect x="6" y="2" width="12" height="20" rx="3" {...p} />
          <Line x1="11" y1="18" x2="13" y2="18" {...p} />
        </>
      );
    case 'shield':
      return (
        <>
          <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" {...p} />
          <Polyline points="9 12 11 14 15 10" {...p} />
        </>
      );
    case 'zap':
      return <Path d="M13 2 3 14h9l-1 8 10-12h-9z" {...p} />;
    case 'target':
      return (
        <>
          <Circle cx="12" cy="12" r="9" {...p} />
          <Circle cx="12" cy="12" r="5" {...p} />
          <Circle cx="12" cy="12" r="1" {...p} />
        </>
      );
    case 'delete':
      return (
        <>
          <Path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" {...p} />
          <Line x1="18" y1="9" x2="12" y2="15" {...p} />
          <Line x1="12" y1="9" x2="18" y2="15" {...p} />
        </>
      );
    case 'search':
      return (
        <>
          <Circle cx="11" cy="11" r="7" {...p} />
          <Line x1="21" y1="21" x2="16.5" y2="16.5" {...p} />
        </>
      );
    case 'piggy':
      return (
        <>
          <Path d="M19 9.5c1 .8 1.5 1.5 1.5 2.5h1v4h-2l-1.5 2v2.5h-3V19h-5v1.5H6V18c-1.8-1.3-3-3.2-3-5.5C3 8.4 6.8 6 11.5 6c1.5 0 2.9.2 4.1.7L18.5 5v4.5z" {...p} />
          <Circle cx="15.5" cy="11" r="0.6" {...p} />
        </>
      );
    case 'bank':
      return (
        <>
          <Polyline points="3 9 12 4 21 9" {...p} />
          <Line x1="3" y1="20" x2="21" y2="20" {...p} />
          <Line x1="6" y1="11" x2="6" y2="17" {...p} />
          <Line x1="10" y1="11" x2="10" y2="17" {...p} />
          <Line x1="14" y1="11" x2="14" y2="17" {...p} />
          <Line x1="18" y1="11" x2="18" y2="17" {...p} />
        </>
      );
    case 'refresh':
      return (
        <>
          <Polyline points="21 4 21 10 15 10" {...p} />
          <Path d="M20.5 14.5A8.5 8.5 0 1 1 18.4 6.6L21 10" {...p} />
        </>
      );
    case 'scale':
      return (
        <>
          <Line x1="12" y1="3" x2="12" y2="21" {...p} />
          <Line x1="7" y1="21" x2="17" y2="21" {...p} />
          <Line x1="4" y1="7" x2="20" y2="7" {...p} />
          <Path d="M4 7l-3 7a3.5 3.5 0 0 0 6 0z" {...p} />
          <Path d="M20 7l-3 7a3.5 3.5 0 0 0 6 0z" {...p} />
        </>
      );
  }
}
