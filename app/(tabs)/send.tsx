import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { View, Image, TouchableOpacity, Modal, KeyboardAvoidingView, Platform, StyleSheet, Alert, ActivityIndicator } from 'react-native'
import React, { useState, useEffect } from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { BlurView } from 'expo-blur';
import { ChevronsRight } from 'lucide-react-native';
import Animated, {
  FadeInDown,
  ZoomIn,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
  interpolate
} from 'react-native-reanimated';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Audio } from 'expo-av';
import { useUserStore } from '@/store/useUserStore';
import { createTransaction, signAndLockTransaction, markAsShared, compactTransaction } from '@/backend/transaction';
import { QRPayloadType, ReceivePayload, TransactionPayload } from '@/types/qr';
import { Buffer } from 'buffer';
import QRCode from 'react-native-qrcode-svg';
import { Transaction } from '@/types/transaction';
import { SwipeToPay } from '@/components/ui/swipe-to-pay';

const Send = () => {

  const insets = useSafeAreaInsets();
  const theme = useColorScheme();
  const isDark = theme === 'dark';
  const { user, refreshUser } = useUserStore();

  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showSignedQR, setShowSignedQR] = useState(false);
  const [isSigning, setIsSigning] = useState(false);

  const [paymentDetails, setPaymentDetails] = useState<{
    recipientId: string;
    recipientName: string;
    recipientPubkey: string;
    amount: number;
    transaction?: Transaction;
  } | null>(null);

  const [signedQRData, setSignedQRData] = useState<string | null>(null);

  // Animation values for scanner lines
  const scanLinePos = useSharedValue(0.5); // Start in middle

  useEffect(() => {
    // Oscillate between 0 and 1
    scanLinePos.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
  }, []);

  const animatedLineTopStyle = useAnimatedStyle(() => {
    return {
      transform: [
        // Top line moves from middle to top (0.5 to 0)
        { translateY: interpolate(scanLinePos.value, [0, 1], [140, 0]) },
        // It expands as it moves
        { scaleX: interpolate(scanLinePos.value, [0, 1], [0.8, 1.2]) }
      ],
      opacity: interpolate(scanLinePos.value, [0, 1], [0.3, 0.8])
    };
  });

  const animatedLineBottomStyle = useAnimatedStyle(() => {
    return {
      transform: [
        // Bottom line moves from middle to bottom (0.5 to 1)
        { translateY: interpolate(scanLinePos.value, [0, 1], [140, 280]) },
        // It expands as it moves
        { scaleX: interpolate(scanLinePos.value, [0, 1], [0.8, 1.2]) }
      ],
      opacity: interpolate(scanLinePos.value, [0, 1], [0.3, 0.8])
    };
  });


  const playScanSound = async () => {
    try {
      const { sound } = await Audio.Sound.createAsync(
        require('@/assets/sounds/ping-for-scan.mp3')
      );
      await sound.playAsync();
      // Unload sound after playing
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync();
        }
      });
    } catch (error) {
      console.log('Error playing sound:', error);
    }
  };

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scanned) return;

    try {
      // 1. Validate Zypp URI format: zypp.pay/r/<base64>
      if (!data.startsWith('zypp.pay/r/')) {
        console.warn('[Scanner] Invalid QR format');
        return;
      }

      setScanned(true);
      playScanSound();

      // 2. Decode Payload
      const base64Data = data.replace('zypp.pay/r/', '');
      const jsonStr = Buffer.from(base64Data, 'base64').toString('utf-8');
      const payload = JSON.parse(jsonStr) as ReceivePayload;

      if (payload.t !== QRPayloadType.RECEIVE) {
        throw new Error('Invalid payload type');
      }

      // 3. Create Intent (Draft)
      const amount = payload.a || 10.00; // Default if not requested
      const tx = await createTransaction(payload.u.p, amount);

      setPaymentDetails({
        recipientId: payload.u.z,
        recipientName: payload.u.z.split('.')[0],
        recipientPubkey: payload.u.p,
        amount: amount,
        transaction: tx
      });

      setShowPaymentModal(true);
    } catch (error) {
      console.error('[Scanner] Error parsing QR:', error);
      setScanned(false);
    }
  };

  const handlePayment = async () => {
    if (!paymentDetails?.transaction) return;

    setIsSigning(true);
    try {
      // 1. Sign and Optimistically Lock Funds
      const signedTx = await signAndLockTransaction(paymentDetails.transaction);

      // 2. Generate Signed QR Payload
      const payload: TransactionPayload = {
        t: QRPayloadType.TRANSACTION,
        h: signedTx.id,
        tx: compactTransaction(signedTx),
        v: 1
      };

      const qrData = `zypp.pay/t/${Buffer.from(JSON.stringify(payload)).toString('base64')}`;
      setSignedQRData(qrData);

      setShowPaymentModal(false);
      setShowSignedQR(true);

      // 3. Mark as shared
      await markAsShared(signedTx.id);

      // 4. Refresh balance in background
      refreshUser();
    } catch (error) {
      console.error('[Payment] Error:', error);
      Alert.alert('Payment Error', (error as Error).message);
    } finally {
      setIsSigning(false);
    }
  };


  if (!permission) {
    return <View className="flex-1 bg-black" />;
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 bg-black items-center justify-center p-6">
        <Text className="text-white text-xl font-bold text-center mb-4">We need your permission to use the camera</Text>
        <TouchableOpacity
          onPress={requestPermission}
          className="bg-[#CBFFBC] px-8 py-4 rounded-2xl"
        >
          <Text className="text-[#204A14] font-bold">Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-black">
      {/* Camera View */}
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
        barcodeScannerSettings={{
          barcodeTypes: ['qr'],
        }}
      />

      <View style={{ flex: 1, paddingBottom: insets.bottom }}>
        {/* Top View (Upside down bottom sheet) */}
        <Animated.View entering={FadeInDown.duration(600).springify()}>
          <BlurView
            intensity={isDark ? 40 : 40}
            tint={isDark ? "dark" : "dark"}
            className="pt-[60px] pb-6 px-6 rounded-b-[32px] overflow-hidden"
          >
            <View className="flex-row items-center justify-between mb-6">
              <View>
                <Text className="text-[#c8c8c8] text-md font-medium">Balance</Text>
                <Text className="text-white text-3xl font-semibold tracking-tighter mt-0.5">
                  ${user?.usdcBalance.toFixed(2) || '0.00'}
                </Text>
              </View>

              {/* Avatar Component */}
              <Animated.View
                entering={ZoomIn.delay(300).duration(600).springify()}
                style={{
                  shadowColor: '#CBFFBC',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3,
                  shadowRadius: 8,
                  elevation: 5,
                }}
              >
                <View
                  className="w-12 h-12 rounded-[14px] items-center justify-center bg-[#CBFFBC]"
                  style={{ overflow: 'hidden' }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      top: -10,
                      left: -10,
                      right: -10,
                      bottom: -10,
                      borderRadius: 24,
                      borderWidth: 10,
                      borderColor: '#CBFFBC',
                      shadowColor: '#204A14',
                      shadowOffset: { width: 0, height: 0 },
                      shadowOpacity: 1,
                      shadowRadius: 3,
                      elevation: 10,
                    }}
                  />
                  <Text style={{ fontFamily: 'avatar' }} className="text-[#204A14] font-avatar text-xl mt-1">
                    {user?.username ? `${user.username.substring(0, 1)}.z` : '?.?'}
                  </Text>
                </View>
              </Animated.View>
            </View>

            {/* Title */}
            <View className="items-center justify-center py-2">
              <Text className="text-white text-xl font-semibold tracking-tighter">Scan to pay</Text>
            </View>
          </BlurView>
        </Animated.View>

        {/* Scan Area Overlay */}
        <Animated.View
          entering={FadeIn.delay(600).duration(800)}
          className="flex-1 items-center justify-center"
        >
          <View className="relative">
            {/* Scan Guide Box */}
            <View className="w-[280px] h-[280px] rounded-[40px] border-2 border-transparent relative overflow-hidden">
              {/* Animated Scan Line - Top */}
              <Animated.View
                className="absolute top-0 left-4 right-4 h-1 bg-[#CBFFBC]"
                style={[
                  {
                    shadowColor: '#CBFFBC',
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 1,
                    shadowRadius: 10,
                    elevation: 10,
                    zIndex: 10
                  },
                  animatedLineTopStyle
                ]}
              />

              {/* Animated Scan Line - Bottom */}
              <Animated.View
                className="absolute top-0 left-4 right-4 h-1 bg-[#CBFFBC]"
                style={[
                  {
                    shadowColor: '#CBFFBC',
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 1,
                    shadowRadius: 10,
                    elevation: 10,
                    zIndex: 10
                  },
                  animatedLineBottomStyle
                ]}
              />

              {/* Corner Guides */}
              <View className="absolute top-0 left-0 w-12 h-12 border-t-4 border-l-4 border-white rounded-tl-[32px]" />
              <View className="absolute top-0 right-0 w-12 h-12 border-t-4 border-r-4 border-white rounded-tr-[32px]" />
              <View className="absolute bottom-0 left-0 w-12 h-12 border-b-4 border-l-4 border-white rounded-bl-[32px]" />
              <View className="absolute bottom-0 right-0 w-12 h-12 border-b-4 border-r-4 border-white rounded-br-[32px]" />
            </View>
          </View>

          <Text className="text-white/60 text-center mt-10 font-medium leading-4 px-10">
            Center the QR code within the frame to scan and pay instantly
          </Text>
        </Animated.View>

        {/* Payment Confirmation Modal */}
        <Modal
          visible={showPaymentModal}
          transparent={true}
          animationType="slide"
          onRequestClose={() => {
            setShowPaymentModal(false);
            setScanned(false);
          }}
        >
          <View className="flex-1 justify-end bg-black/80">
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => {
                setShowPaymentModal(false);
                setScanned(false);
              }}
              className="flex-1"
            />
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              className={cn(
                "rounded-t-[40px] px-6 pt-2 pb-10",
                isDark ? "bg-[#0A0A0A]" : "bg-white"
              )}
            >
              {/* Handle */}
              <View className="items-center mb-8">
                <View className="w-12 h-1.5 rounded-full bg-gray-300 dark:bg-white/10" />
              </View>

              <View className="items-center mb-6">
                <Text className="text-2xl font-semibold">Confirm Payment</Text>
              </View>

              {/* Recipient Card */}
              <View className={cn(
                "w-full rounded-[32px] p-6 mb-6 items-center",
                isDark ? "bg-[#1A1A1A]" : "bg-[#F5F5F5]"
              )}>
                <View
                  className="w-20 h-20 rounded-[24px] items-center justify-center bg-[#CBFFBC] mb-4"
                  style={{ overflow: 'hidden' }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      top: -10,
                      left: -10,
                      right: -10,
                      bottom: -10,
                      borderRadius: 40,
                      borderWidth: 15,
                      borderColor: '#CBFFBC',
                      shadowColor: '#204A14',
                      shadowOffset: { width: 0, height: 0 },
                      shadowOpacity: 1,
                      shadowRadius: 5,
                      elevation: 10,
                    }}
                  />
                  <Text style={{ fontFamily: 'avatar' }} className="text-[#204A14] font-avatar text-3xl mt-2">
                    {paymentDetails?.recipientName ? `${paymentDetails.recipientName.substring(0, 1)}.z` : '?.?'}
                  </Text>
                </View>
                <Text className="text-xl font-bold">{paymentDetails?.recipientId}</Text>
                <Text className="text-base opacity-40 font-medium">Recipient</Text>
              </View>

              {/* Amount Display */}
              <View className="items-center mb-8">
                <Text className="text-base font-medium opacity-40">Amount to pay</Text>
                <View className="flex-row items-baseline mt-1">
                  <Text className="text-[56px] font-medium tracking-tighter">${paymentDetails?.amount?.toFixed(2) || '0.00'}</Text>
                  <Text className="text-xl font-semibold opacity-40 ml-2">USDC</Text>
                </View>
                <Text className="text-sm font-medium opacity-30 mt-1">
                  Available: ${user?.usdcBalance.toFixed(2)} USDC
                </Text>
              </View>

              {/* Action Buttons */}
              <View className="items-center mb-8">
                <SwipeToPay
                  onSwipeComplete={handlePayment}
                  isLoading={isSigning}
                  isDark={isDark}
                />

                <TouchableOpacity
                  onPress={() => {
                    setShowPaymentModal(false);
                    setScanned(false);
                  }}
                  disabled={isSigning}
                  className="mt-6"
                >
                  <Text className={cn(
                    "text-lg font-semibold",
                    isDark ? "text-white/40" : "text-black/40"
                  )}>Cancel</Text>
                </TouchableOpacity>
              </View>

              {/* Footer */}
              <View className="items-center">
                <View className="flex-row items-center gap-1">
                  <Text className={cn(
                    "text-sm font-medium tracking-tighter",
                    isDark ? "text-white/40" : "text-black/40"
                  )}>
                    Payments Powered by
                  </Text>
                  <Image
                    source={isDark ? require('@/assets/images/zypplabs-dark.png') : require('@/assets/images/zypplabs-light.png')}
                    className="w-16 h-5 -mt-0.5"
                    resizeMode="contain"
                  />
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>

        {/* Signed Transaction QR Modal */}
        <Modal
          visible={showSignedQR}
          transparent={true}
          animationType="fade"
          onRequestClose={() => {
            setShowSignedQR(false);
            setScanned(false);
          }}
        >
          <View className="flex-1 bg-black/95 items-center justify-center p-6">
            <Animated.View
              entering={ZoomIn.duration(600).springify()}
              className="w-full max-w-[340px] items-center"
            >
              <View className="bg-white p-8 rounded-[48px] items-center w-full">
                <Text className="text-black text-2xl font-bold mb-2 text-center">Payment Generated</Text>
                <Text className="text-black/60 text-base font-medium mb-6 text-center">
                  Your money is safely locked. Have the recipient scan this QR to accept the offline payment.
                </Text>

                <View className="p-4 bg-white rounded-[32px] shadow-2xl">
                  {signedQRData && (
                    <QRCode
                      value={signedQRData}
                      size={240}
                      color="black"
                      backgroundColor="white"
                      logo={require('@/assets/images/qr-zypp.png')}
                      logoSize={50}
                      logoBackgroundColor='white'
                      logoMargin={10}
                      logoBorderRadius={5}
                    />
                  )}
                </View>

                <View className="mt-8 items-center">
                  <Text className="text-black text-xl font-bold">${paymentDetails?.amount.toFixed(2)} USDC</Text>
                  <Text className="text-black/40 font-medium">Payment to {paymentDetails?.recipientId}</Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => {
                  setShowSignedQR(false);
                  setScanned(false);
                }}
                className="mt-12 bg-[#CBFFBC] h-16 px-12 rounded-[24px] items-center justify-center"
              >
                <Text className="text-[#204A14] text-lg font-bold">Done</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
        </Modal>
      </View>
    </View>
  )
}

export default Send
