import React, { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Colors } from '../theme/colors';

interface Props {
  phase: 'night' | 'day';
}

const TOTAL_MS = 1100;

// 進入夜晚 / 白天時淡入淡出約 1 秒的提示，不攔截點擊
export default function PhaseTransition({ phase }: Props) {
  const [visible, setVisible] = useState(true);
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withSequence(
      withTiming(1, { duration: 300, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: 300 }),
      withTiming(0, { duration: 500, easing: Easing.in(Easing.quad) }),
    );
    const timer = setTimeout(() => setVisible(false), TOTAL_MS + 100);
    return () => clearTimeout(timer);
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  if (!visible) return null;
  const isNight = phase === 'night';
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.overlay,
        { backgroundColor: isNight ? 'rgba(5,7,16,0.92)' : 'rgba(42,28,10,0.92)' },
        animatedStyle,
      ]}
    >
      <Text style={styles.text}>{isNight ? '天黑請閉眼 🌙' : '天亮了 ☀️'}</Text>
      <Text style={[styles.bar, { backgroundColor: Colors.primary }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    elevation: 100,
  },
  text: { color: Colors.text, fontSize: 30, fontWeight: 'bold', letterSpacing: 2 },
  bar: { width: 48, height: 3, borderRadius: 2, marginTop: 14 },
});
