import React from 'react';
import { StyleSheet, View, Dimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  runOnJS,
  interpolate,
  Extrapolate,
} from 'react-native-reanimated';
import { ChevronsRight } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Text, cn } from './index';

interface SwipeToPayProps {
  onSwipeComplete: () => void;
  isDark?: boolean;
  isLoading?: boolean;
}

const BUTTON_WIDTH = Dimensions.get('window').width - 48;
const HANDLE_SIZE = 56;
const SWIPE_RANGE = BUTTON_WIDTH - HANDLE_SIZE - 8;

export const SwipeToPay: React.FC<SwipeToPayProps> = ({
  onSwipeComplete,
  isDark = true,
  isLoading = false
}) => {
  const translateX = useSharedValue(0);
  const isCompleted = useSharedValue(false);
  const startX = useSharedValue(0);

  const gesture = Gesture.Pan()
    .enabled(!isLoading)
    .onStart(() => {
      startX.value = translateX.value;
      runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Light);
    })
    .onUpdate((event) => {
      if (isCompleted.value) return;

      const newVal = startX.value + event.translationX;
      translateX.value = Math.min(Math.max(0, newVal), SWIPE_RANGE);

      // Simple interval-based haptic feedback
      // We can't easily track the "last value" in the same way here without another shared value
    })
    .onEnd(() => {
      if (translateX.value > SWIPE_RANGE * 0.8) {
        translateX.value = withSpring(SWIPE_RANGE);
        isCompleted.value = true;
        runOnJS(Haptics.notificationAsync)(Haptics.NotificationFeedbackType.Success);
        runOnJS(onSwipeComplete)();
      } else {
        translateX.value = withSpring(0);
        runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Medium);
      }
    });

  const handleStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: translateX.value }],
    };
  });

  const textStyle = useAnimatedStyle(() => {
    return {
      opacity: interpolate(
        translateX.value,
        [0, SWIPE_RANGE * 0.5],
        [1, 0],
        Extrapolate.CLAMP
      ),
      transform: [
        {
          translateX: interpolate(
            translateX.value,
            [0, SWIPE_RANGE],
            [0, 20],
            Extrapolate.CLAMP
          ),
        },
      ],
    };
  });

  const progressStyle = useAnimatedStyle(() => {
    return {
      width: translateX.value + HANDLE_SIZE + 8,
    };
  });

  const arrowStyle = useAnimatedStyle(() => {
    return {
      opacity: interpolate(
        translateX.value,
        [0, SWIPE_RANGE * 0.2],
        [1, 0],
        Extrapolate.CLAMP
      ),
    };
  });

  return (
    <View
      className={cn(
        "w-full h-16 rounded-[24px] overflow-hidden justify-center px-1",
        isDark ? "bg-white/5" : "bg-black/5"
      )}
      style={{ width: BUTTON_WIDTH }}
    >
      {/* Background Text */}
      <Animated.View style={[textStyle, styles.textContainer]}>
        <Text className={cn(
          "text-lg font-bold",
          isDark ? "text-white/30" : "text-black/30"
        )}>
          {isLoading ? "Signing..." : "Slide to Pay"}
        </Text>
      </Animated.View>

      {/* Progress Background */}
      <Animated.View
        style={[progressStyle, styles.progress]}
        className="bg-[#CBFFBC]/20"
      />

      {/* Handle */}
      <GestureDetector gesture={gesture}>
        <Animated.View style={[handleStyle, styles.handle]} className="bg-[#CBFFBC]">
          <Animated.View style={arrowStyle}>
            <ChevronsRight size={28} color="#204A14" />
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
};

const styles = StyleSheet.create({
  handle: {
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#CBFFBC',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  textContainer: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 0,
  },
  progress: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    zIndex: -1,
  }
});
