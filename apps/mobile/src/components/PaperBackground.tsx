import { StyleSheet, View, useWindowDimensions } from 'react-native'
import Svg, { Line } from 'react-native-svg'

/** A fixed 32px ledger ruling behind paper screens. */
export function PaperBackground() {
  const { width, height } = useWindowDimensions()
  const lines: number[] = []
  for (let y = 31; y < height; y += 32) lines.push(y)

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        {lines.map((y) => (
          <Line
            key={y}
            x1={0}
            y1={y}
            x2={width}
            y2={y}
            stroke="rgba(10, 10, 10, 0.055)"
            strokeWidth={1}
          />
        ))}
      </Svg>
    </View>
  )
}
