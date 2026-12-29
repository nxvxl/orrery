import Svg, { Circle, Ellipse, G, Rect } from 'react-native-svg'

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="Orrery">
      <Rect
        x="1"
        y="1"
        width="46"
        height="46"
        rx="9"
        fill="#0a0a0a"
        stroke="#ffffff"
        strokeOpacity={0.16}
      />
      <G fill="none" stroke="#ffffff" strokeLinecap="round" strokeWidth={1.5}>
        <G transform="rotate(-26 24 24)">
          <Ellipse cx="24" cy="24" rx="15.75" ry="5.8" strokeOpacity={0.72} />
        </G>
        <G transform="rotate(30 24 24)">
          <Ellipse cx="24" cy="24" rx="15.75" ry="5.8" strokeOpacity={0.34} />
        </G>
      </G>
      <Circle cx="24" cy="24" r="6.2" fill="#ffffff" />
      <Circle cx="24" cy="24" r="2.05" fill="#0a0a0a" />
      <Circle cx="35.8" cy="28" r="1.8" fill="#ffffff" />
      <Circle cx="12.9" cy="14.75" r="1.45" fill="#ffffff" />
    </Svg>
  )
}
