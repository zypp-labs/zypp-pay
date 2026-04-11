import React, { useEffect, useState } from 'react';
import { View, StyleSheet, AppState, Platform, Image, TouchableOpacity } from 'react-native';
import { BlurView } from 'expo-blur';
import { useUserStore } from '@/store/useUserStore';
import { Text, useColorScheme, SafeAreaView } from '@/components/ui';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import PinInput from './pin-input';
import * as Haptics from 'expo-haptics';

export const PrivacyOverlay = ({ children }: { children: React.ReactNode }) => {
  const { user, localState, authenticateWithBiometrics, verifyPin } = useUserStore();
  const [appState, setAppState] = useState(AppState.currentState);
  const [pin, setPin] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorCount, setErrorCount] = useState(0);

  const theme = useColorScheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      setAppState(nextAppState);
      if (nextAppState === 'active') {
        setPin('');
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  const isLocked = user && !localState?.isAuth;
  const isBackgrounded = appState.match(/inactive|background/);
  const showOverlay = isLocked || isBackgrounded;

  const handleBiometricUnlock = async () => {
    if (localState?.biometricsEnabled) {
      const success = await authenticateWithBiometrics();
      if (success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    }
  };

  const handlePinComplete = async (enteredPin: string) => {
    setIsVerifying(true);
    const isValid = await verifyPin(enteredPin);

    if (isValid) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPin('');
      setErrorCount(0);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setPin('');
      setErrorCount(prev => prev + 1);
    }
    setIsVerifying(false);
  };

  // If no user profile exists and not backgrounded, don't show anything
  if (!user && !isBackgrounded) {
    return <View style={styles.container}>{children}</View>;
  }

  return (
    <View style={styles.container}>
      {children}

      {showOverlay && (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(200)}
          style={[StyleSheet.absoluteFill, styles.overlay]}
          pointerEvents={isLocked && !isBackgrounded ? 'auto' : 'none'}
        >
          {Platform.OS === 'ios' ? (
            <BlurView
              intensity={isDark ? 80 : 60}
              tint={isDark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }]} />
          )}

          {isLocked && !isBackgrounded && (
            <SafeAreaView className="flex-1 px-6">
              <View className='absolute left-0 right-0 top-0 bottom-0'>
                {isDark ?
                  <Image source={require('@/assets/images/bottom-gradient-dark.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" /> :
                  <Image source={require('@/assets/images/bottom-gradient.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" />
                }
              </View>

              <View className="flex-1 items-start justify-center">
                <Image
                  source={isDark ? require('@/assets/images/zypplabs-dark.png') : require('@/assets/images/zypplabs-light.png')}
                  style={{ width: 120, height: 40, marginBottom: 60, opacity: 1 }}
                  resizeMode="contain"
                />

                <View className="items-start w-full mb-10">
                  <Text className="text-3xl font-semibold tracking-[-0.9] mb-2">Wallet Locked</Text>
                  <Text className="text-lg font-semibold tracking-[-0.5] leading-tight opacity-60">
                    {errorCount > 0
                      ? `Invalid PIN (${errorCount} attempts). Please try again.`
                      : 'Enter your PIN to access your Zypp Pay wallet. Zypp Labs doesn’t know your pin.'}
                  </Text>
                </View>

                <View className="w-full mb-10">
                  <PinInput
                    value={pin}
                    onChange={setPin}
                    onComplete={handlePinComplete}
                    autoFocus={true}
                    secure={true}
                  />
                </View>

                {localState?.biometricsEnabled && (
                  <TouchableOpacity
                    onPress={handleBiometricUnlock}
                    className="flex-row items-center gap-2 p-4"
                  >
                    <Image
                      source={require('@/assets/icons/biometrics.png')}
                      className="w-6 h-6"
                      style={{ tintColor: isDark ? 'white' : 'black', opacity: 0.6 }}
                    />
                    <Text className="text-base font-semibold opacity-60">Unlock with Biometrics</Text>
                  </TouchableOpacity>
                )}
              </View>
            </SafeAreaView>
          )}
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    zIndex: 9999,
  },
});

