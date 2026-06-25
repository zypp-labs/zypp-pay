import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text as NativeText, View, Image, TouchableOpacity, Modal, StyleSheet, Alert, ActivityIndicator, TextInput, Keyboard, TouchableWithoutFeedback, ScrollView, Dimensions } from 'react-native'
import React, { useState, useEffect, useRef } from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { BlurView } from 'expo-blur';
import Animated, {
  FadeInDown,
  FadeInUp,
  FadeOut,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
  interpolate,
  ZoomIn,
} from 'react-native-reanimated';
import { CameraView, Camera, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import { useUserStore } from '@/store/useUserStore';
import { createTransaction, signAndLockTransaction, markAsShared, compactTransaction, getTransactionDetails } from '@/backend/transaction';
import { QRPayloadType, ReceivePayload, TransactionPayload } from '@/types/qr';
import { Buffer } from 'buffer';
import QRCode from 'react-native-qrcode-svg';
import { Transaction, TransactionStatus } from '@/types/transaction';
import { SwipeToPay } from '@/components/ui/swipe-to-pay';
import PinInput from '@/components/ui/pin-input';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { getPaymentStatusLabel } from '@/utils/payment-status-label';
import { Copy, Lock, Maximize2, Minimize2 } from 'lucide-react-native';
import QRCodeStyled from 'react-native-qrcode-styled';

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
  const [signedTxId, setSignedTxId] = useState<string | null>(null);
  const [signedAt, setSignedAt] = useState<number | null>(null);
  const [relayStatus, setRelayStatus] = useState<TransactionStatus | null>(null);
  const [showPinInModal, setShowPinInModal] = useState(false);
  const [pin, setPin] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [qrExpanded, setQrExpanded] = useState(false);
  const amountRef = useRef<TextInput>(null);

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

  useEffect(() => {
    if (!showSignedQR || !signedTxId) return;

    const pollStatus = async () => {
      const tx = await getTransactionDetails(signedTxId);
      if (tx) setRelayStatus(tx.status);
    };

    pollStatus();
    const interval = setInterval(pollStatus, 2000);
    return () => clearInterval(interval);
  }, [showSignedQR, signedTxId]);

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

  const handleUploadQR = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: false,
        quality: 1,
      });

      if (result.canceled) return;

      const uri = result.assets[0].uri;
      const found = await Camera.scanFromURLAsync(uri, ['qr']);

      if (!found || found.length === 0) {
        Alert.alert('No QR found', 'Could not detect a Zypp QR code in this image.');
        return;
      }

      // Delay so the ImagePicker sheet fully dismisses before the payment modal presents
      setTimeout(() => handleBarCodeScanned({ data: found[0].data }), 500);
    } catch (e) {
      Alert.alert('Error', (e as Error).message);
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
      const amount = payload.a ?? 0;
      const tx = await createTransaction(payload.u.p, amount, payload.u.z);

      setPaymentDetails({
        recipientId: payload.u.z,
        recipientName: payload.u.z.split('.')[0],
        recipientPubkey: payload.u.p,
        amount: amount,
        transaction: tx
      });

      setAmountInput(amount > 0 ? String(amount) : '');
      setShowPaymentModal(true);
    } catch (error) {
      console.error('[Scanner] Error parsing QR:', error);
      setScanned(false);
    }
  };

  const handlePayment = async (enteredPin?: string) => {
    if (!paymentDetails?.transaction) return;

    setIsSigning(true);
    try {
      let tx = paymentDetails.transaction;
      const amount = paymentDetails.amount;
      if (Math.abs(tx.amount - amount) > 0.001) {
        tx = await createTransaction(paymentDetails.recipientPubkey, amount, paymentDetails.recipientId);
        setPaymentDetails((prev) =>
          prev ? { ...prev, transaction: tx, amount } : prev,
        );
      }

      const signedTx = await signAndLockTransaction(tx, enteredPin);

      const payload: TransactionPayload = {
        t: QRPayloadType.TRANSACTION,
        h: signedTx.id,
        tx: compactTransaction(signedTx),
        v: 1
      };

      const qrData = `zypp.pay/t/${Buffer.from(JSON.stringify(payload)).toString('base64')}`;
      setSignedQRData(qrData);
      setSignedTxId(signedTx.id);
      setSignedAt(signedTx.timestamp);
      setRelayStatus(TransactionStatus.LOCKED);

      setShowPinInModal(false);
      setShowSignedQR(true);

      await markAsShared(signedTx.id);
      setRelayStatus(TransactionStatus.SHARED);

      refreshUser();
    } catch (error) {
      console.error('[Payment] Error:', error);
      setShowPinInModal(false);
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

  const availableBalance = (user?.usdcBalance ?? 0) - (user?.lockedUsdc ?? 0);
  const currentAmount = paymentDetails?.amount ?? 0;
  const isAmountInvalid = currentAmount === 0 || currentAmount > availableBalance;
  const isOverLimit = currentAmount > availableBalance && currentAmount > 0;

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
                  ${((user?.usdcBalance ?? 0) - (user?.lockedUsdc ?? 0)).toFixed(2)}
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

          <TouchableOpacity
            onPress={handleUploadQR}
            activeOpacity={0.7}
            className="mt-6 flex-row items-center gap-2 bg-white/10 px-5 py-3 rounded-2xl"
          >
            <Image
              source={require('@/assets/icons/receive-dark.png')}
              className="w-4 h-4"
              style={{ tintColor: 'white' }}
            />
            <Text className="text-white font-semibold text-sm">Upload from Photos</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Payment Confirmation Modal */}
        <Modal
          visible={showPaymentModal}
          transparent={false}
          animationType="slide"
          onShow={() => setTimeout(() => amountRef.current?.focus(), 50)}
          onRequestClose={() => {
            if (isSigning) return;
            setShowPaymentModal(false);
            setShowPinInModal(false);
            setShowSignedQR(false);
            setScanned(false);
          }}
        >
          <GestureHandlerRootView style={{ flex: 1, backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }}>
            <View style={{ flex: 1 }}>

              {/* ── Signing ── */}
              {isSigning && (
                <Animated.View
                  entering={FadeIn.duration(220)}
                  style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }]}
                >
                  <View style={{
                    width: 80, height: 80, borderRadius: 40,
                    alignItems: 'center', justifyContent: 'center', marginBottom: 24,
                  }}>
                    <ActivityIndicator size="large" color={isDark ? '#CBFFBC' : 'black'} />
                  </View>
                  <Text style={{ fontSize: 20, fontWeight: '700', color: isDark ? 'white' : 'black', letterSpacing: -0.4 }}>Processing</Text>
                  <Text style={{ fontSize: 13, color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)', fontWeight: '500', marginTop: 6 }}>
                    Signing transaction on Solana
                  </Text>
                </Animated.View>
              )}

              {/* ── QR Receipt ── */}
              {!isSigning && showSignedQR && (
                <Animated.View
                  entering={FadeIn.duration(320)}
                  exiting={FadeOut.duration(200)}
                  style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }]}
                >
                  <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 88 }}
                    showsVerticalScrollIndicator={false}
                  >
                    {/* Receipt card */}
                    <Animated.View
                      entering={FadeInDown.delay(80).duration(400).springify()}
                      style={{
                        borderRadius: 32, overflow: 'hidden',
                        backgroundColor: isDark ? '#1C1C1C' : '#FFFFFF',
                        shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
                        shadowOpacity: isDark ? 0.5 : 0.1, shadowRadius: 24,
                      }}
                    >
                      {/* Green header with QR */}
                      <View style={{ backgroundColor: '#CBFFBC', alignItems: 'center', paddingTop: 28, paddingBottom: 28, paddingHorizontal: 24 }}>
                        <NativeText style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.3, color: 'rgba(10,31,5,0.5)', marginBottom: 20 }}>
                          Payment Generated
                        </NativeText>
                        <TouchableOpacity
                          onPress={() => setQrExpanded(true)}
                          activeOpacity={0.85}
                          style={{ backgroundColor: 'white', padding: 12, borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12 }}
                        >
                          {signedQRData && (
                            // <QRCodeStyled
                            // data={signedQRData}
                            // size={320}
                            // pieceScale={0.9}
                            // pieceCornerType="rounded"
                            // pieceBorderRadius={2.9}
                            // color="#000000"
                            // {...({ errorCorrectionLevel: 'A' } as any)}
                            // outerEyesOptions={{ borderRadius: 2}}
                            // innerEyesOptions={{ borderRadius: 7 }}
                            // logo={{
                            //   href: require('@/assets/images/qr-zypp.png'),
                            //   padding: 6,
                            //   scale: 1.3,
                            // }}
                            // />

                            <QRCode
                            value={signedQRData}
                            size={270}
                            color="black"
                            backgroundColor="white"
                            logo={require('@/assets/images/qr-zypp.png')}
                            logoSize={30}
                            logoBackgroundColor='white'
                            logoMargin={8}
                            logoBorderRadius={5}
                          />
                          )}
                        </TouchableOpacity>
                        <NativeText style={{ fontSize: 30, fontWeight: '800', color: '#0A1F05', marginTop: 20, letterSpacing: -1, fontFamily: 'ui-rounded' }}>
                          ${paymentDetails?.amount.toFixed(2)} USDC
                        </NativeText>
                        <NativeText style={{ fontSize: 13, color: 'rgba(10,31,5,0.5)', fontWeight: '600', marginTop: 4 }}>
                          to {paymentDetails?.recipientId}
                        </NativeText>
                        {/* Expand icon */}
                        <TouchableOpacity
                          onPress={() => setQrExpanded(true)}
                          style={{ position: 'absolute', bottom: 14, right: 16, width: 30, height: 30, borderRadius: 9, backgroundColor: 'rgba(10,31,5,0.1)', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Maximize2 size={14} color="rgba(10,31,5,0.5)" />
                        </TouchableOpacity>
                      </View>

                      {/* Status badge */}
                      {relayStatus && (
                        <View style={{
                          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
                          paddingVertical: 11,
                          backgroundColor: relayStatus === TransactionStatus.SHARED ? 'rgba(74,222,128,0.08)' : 'rgba(245,158,11,0.08)',
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                        }}>
                          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: relayStatus === TransactionStatus.SHARED ? '#4ADE80' : '#F59E0B' }} />
                          <NativeText style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: relayStatus === TransactionStatus.SHARED ? '#4ADE80' : '#F59E0B' }}>
                            {getPaymentStatusLabel(relayStatus)}
                          </NativeText>
                        </View>
                      )}

                      {/* Detail rows */}
                      <View style={{ paddingHorizontal: 20, paddingVertical: 4 }}>
                        {[
                          { label: 'From', value: user?.zyppId ?? '—', icon: null, color: null },
                          { label: 'To', value: paymentDetails?.recipientId ?? '—', icon: null, color: null },
                          { label: 'Sent at', value: signedAt ? (() => { const d = new Date(signedAt); return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`; })() : '—', icon: null, color: null },
                          { label: 'Network', value: 'Solana', icon: 'sol', color: null },
                          { label: 'Fee', value: '$0.00 · Gasless', icon: null, color: '#4ADE80' },
                          { label: 'Transaction ID', value: signedTxId ? `${signedTxId.slice(0, 6)}...${signedTxId.slice(-4)}` : '—', icon: null, color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)' },
                        ].map((row, i, arr) => {
                          // Add a Clipboard for Tx ID row
                          const isTxId = row.label === "Tx ID" && signedTxId;
                          return (
                            <View
                              key={row.label}
                              style={{
                                flexDirection: 'row',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                paddingVertical: 13,
                                borderBottomWidth: i < arr.length - 1 ? StyleSheet.hairlineWidth : 0,
                                borderBottomColor: isDark
                                  ? 'rgba(255,255,255,0.06)'
                                  : 'rgba(0,0,0,0.06)',
                              }}
                            >
                              <NativeText
                                style={{
                                  fontSize: 13,
                                  color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.38)',
                                  fontWeight: '500',
                                }}
                              >
                                {row.label}
                              </NativeText>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                {row.icon === 'sol' && (
                                  <Image
                                    source={require('@/assets/images/sol-icon.png')}
                                    style={{ width: 15, height: 12 }}
                                  />
                                )}
                                <NativeText
                                  style={{
                                    fontSize: 13,
                                    fontWeight: '600',
                                    color: row.color ?? (isDark ? 'white' : 'black'),
                                  }}
                                >
                                  {row.value}
                                </NativeText>
                                {isTxId && (
                                  <TouchableOpacity
                                    onPress={() => {
                                      // Import at top if not yet:
                                      // import * as Clipboard from 'expo-clipboard'
                                      import('expo-clipboard').then(Clipboard => {
                                        Clipboard.setStringAsync(signedTxId);
                                      });
                                      // Show a brief toast or feedback if desired
                                      if (typeof Alert !== 'undefined') {
                                        Alert.alert('Copied!', 'Transaction ID copied to clipboard.');
                                      }
                                    }}
                                    style={{
                                      marginLeft: 4,
                                      padding: 4,
                                      borderRadius: 7,
                                      backgroundColor: isDark ? 'rgba(200,255,188,0.06)' : 'rgba(32,74,20,0.06)',
                                    }}
                                    accessibilityLabel="Copy Transaction ID"
                                  >
                                    <Copy size={13} color={isDark ? '#CBFFBC' : '#204A14'} />
                                  </TouchableOpacity>
                                )}
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </Animated.View>


                    {/* Hint text */}
                    <Animated.View entering={FadeInUp.delay(200).duration(300)} style={{ alignItems: 'center', marginTop: 16, paddingHorizontal: 8 }}>
                      <NativeText style={{ fontSize: 12, color: isDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.3)', textAlign: 'center', fontWeight: '500', lineHeight: 14 }}>
                        Have the recipient scan this QR code to accept the payment. Your funds are safely locked.
                      </NativeText>
                    </Animated.View>
                  </ScrollView>

                  {/* Done button pinned to bottom */}
                  <Animated.View
                    entering={FadeInUp.delay(160).duration(320).springify()}
                    style={{ position: 'absolute', bottom: insets.bottom + 16, left: 16, right: 16 }}
                  >
                    <TouchableOpacity
                      onPress={() => {
                        setShowSignedQR(false);
                        setShowPinInModal(false);
                        setShowPaymentModal(false);
                        setScanned(false);
                        setSignedTxId(null);
                        setSignedAt(null);
                        setRelayStatus(null);
                        setPin('');
                        setAmountInput('');
                        setPaymentDetails(null);
                      }}
                      style={{ backgroundColor: isDark ? '#7CBB6B' : 'black', height: 48, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <NativeText style={{ fontSize: 17, fontWeight: '700', color: isDark ? '#204A14' : 'white', fontFamily: 'ui-rounded' }}>Done</NativeText>
                    </TouchableOpacity>
                  </Animated.View>

                  {/* ── Expanded QR overlay ── */}
                  {qrExpanded && (
                    <Animated.View
                      entering={FadeIn.duration(140)}
                      exiting={FadeOut.duration(120)}
                      style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.93)', alignItems: 'center', justifyContent: 'center', zIndex: 50 }]}
                    >
                      <TouchableWithoutFeedback onPress={() => setQrExpanded(false)}>
                        <View style={StyleSheet.absoluteFill} />
                      </TouchableWithoutFeedback>

                      <Animated.View entering={ZoomIn.duration(180)}>
                        <View style={{ backgroundColor: 'white', padding: 16, borderRadius: 28, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 24 }}>
                          {signedQRData && (
                            <QRCode
                              value={signedQRData}
                              size={Dimensions.get('window').width - 96}
                              color="black"
                              backgroundColor="white"
                              logo={require('@/assets/images/qr-zypp.png')}
                              logoSize={56}
                              logoBackgroundColor='white'
                              logoMargin={10}
                              logoBorderRadius={6}
                            />
                          )}
                        </View>
                      </Animated.View>

                      <TouchableOpacity
                        onPress={() => setQrExpanded(false)}
                        style={{ marginTop: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 13, paddingHorizontal: 28, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 100 }}
                      >
                        <Minimize2 size={16} color="white" />
                        <NativeText style={{ color: 'white', fontSize: 15, fontWeight: '600', fontFamily: 'ui-rounded' }}>Minimize</NativeText>
                      </TouchableOpacity>
                    </Animated.View>
                  )}
                </Animated.View>
              )}

              {/* ── PIN entry ── */}
              {!isSigning && !showSignedQR && showPinInModal && (
                <Animated.View
                  entering={FadeIn.duration(260)}
                  exiting={FadeOut.duration(180)}
                  style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }]}
                >
                  <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                    <View style={{ flex: 1 }}>
                      {/* Centered content */}
                      <View style={{ flex: 1, alignItems: 'center', paddingTop: insets.top + 100, paddingHorizontal: 32 }}>

                        <Animated.View
                          entering={FadeInDown.delay(60).duration(300).springify()}
                          style={{
                            width: 63,
                            height: 63,
                            borderRadius: 28,
                            backgroundColor: '#B0EA9E',

                            alignItems: 'center',
                            justifyContent: 'center',

                          }}>
                          <Lock size={30} strokeWidth={2.3} color="#204A14" />
                        </Animated.View>



                        <Animated.View entering={FadeInDown.delay(100).duration(300).springify()} style={{ alignItems: 'center', marginBottom: 6, marginTop: 20 }}>
                          <NativeText style={{ fontSize: 26, fontWeight: '700', color: isDark ? 'white' : 'black', letterSpacing: -0.6, textAlign: 'center' }}>
                            Enter your PIN
                          </NativeText>
                        </Animated.View>

                        <Animated.View entering={FadeInDown.delay(130).duration(300).springify()} style={{ alignItems: 'center', marginBottom: 48 }}>
                          <NativeText style={{ fontSize: 14, color: isDark ? 'rgba(255,255,255,0.38)' : 'rgba(0,0,0,0.38)', fontWeight: '500', textAlign: 'center', lineHeight: 21 }}>
                            ${paymentDetails?.amount?.toFixed(2)} USDC  ·  {paymentDetails?.recipientId}
                          </NativeText>
                        </Animated.View>

                        <Animated.View entering={FadeInDown.delay(160).duration(300).springify()}>
                          <PinInput
                            length={4}
                            value={pin}
                            onChange={setPin}
                            onComplete={async (enteredPin) => {
                              setShowPinInModal(false);
                              setPin('');
                              await handlePayment(enteredPin);
                            }}
                            secure={true}
                            autoFocus={true}
                            hideNumpad={true}
                          />
                        </Animated.View>
                      </View>

                      <Animated.View
                        entering={FadeIn.delay(220).duration(280)}
                        style={{ position: 'absolute', bottom: insets.bottom + 32, left: 0, right: 0, alignItems: 'center' }}
                      >
                        <TouchableOpacity
                          onPress={() => { setShowPinInModal(false); setPin(''); }}
                          style={{ paddingVertical: 12, paddingHorizontal: 36, borderRadius: 999, backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)' }}
                          className="bg-white/10 rounded-full"
                        >
                          <NativeText style={{ fontSize: 15, fontWeight: '600', color: isDark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.7)' }}>Cancel</NativeText>
                        </TouchableOpacity>
                      </Animated.View>
                    </View>
                  </TouchableWithoutFeedback>
                </Animated.View>
              )}

              {/* ── Payment details ── */}
              {!isSigning && !showSignedQR && !showPinInModal && (
                <Animated.View
                  entering={FadeIn.duration(260)}
                  exiting={FadeOut.duration(180)}
                  style={StyleSheet.absoluteFill}
                >
                  <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                    <View style={{ flex: 1 }}>
                      {/* Header */}
                      <Animated.View
                        entering={FadeInDown.duration(320).springify()}
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: 10 }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: '#CBFFBC', alignItems: 'center', justifyContent: 'center' }}>
                            <Image source={require('@/assets/images/pay-icon.png')} style={{ width: 17, height: 17, tintColor: '#204A14' }} />
                          </View>
                          <Text style={{ fontSize: 15, fontWeight: '600', color: isDark ? 'white' : 'black' }}>Pay with Zypp</Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => { setShowPaymentModal(false); setScanned(false); }}
                          style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Text style={{ fontSize: 14, color: isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.4)', fontWeight: '600', lineHeight: 18 }}>✕</Text>
                        </TouchableOpacity>
                      </Animated.View>

                      {/* Amount hero */}
                      <Animated.View
                        entering={FadeInDown.delay(60).duration(320).springify()}
                        style={{ alignItems: 'center', paddingTop: 32, paddingHorizontal: 24, paddingBottom: 4 }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '600', letterSpacing: 1.2, textTransform: 'uppercase', color: isDark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.3)', marginBottom: 12 }}>
                          Sending
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 3 }}>
                          <Text style={{ fontSize: 28, fontWeight: '700', color: isOverLimit ? '#ef4444' : isDark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.35)', marginTop: 14, letterSpacing: -0.5 }}>$</Text>
                          <TextInput
                            ref={amountRef}
                            value={amountInput}
                            onChangeText={(v) => {
                              const clean = v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/(\.\d{2})\d+/, '$1');
                              setAmountInput(clean);
                              setPaymentDetails(prev => prev ? { ...prev, amount: parseFloat(clean) || 0 } : prev);
                            }}
                            placeholder="0.00"
                            placeholderTextColor={isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)'}
                            keyboardType="decimal-pad"
                            style={{ fontSize: 68, fontWeight: '700', color: isOverLimit ? '#ef4444' : isDark ? 'white' : 'black', minWidth: 80, letterSpacing: -2.5, lineHeight: 76, fontFamily: 'ui-rounded' }}
                          />
                        </View>
                        <Text style={{ fontSize: 12, fontWeight: '500', marginTop: 4, color: isOverLimit ? '#ef4444' : isDark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.28)' }}>
                          {isOverLimit ? 'Exceeds available balance' : `Available $${availableBalance.toFixed(2)} USDC`}
                        </Text>
                      </Animated.View>

                      {/* Detail card */}
                      <Animated.View
                        entering={FadeInDown.delay(120).duration(320).springify()}
                        style={{
                          marginHorizontal: 16, marginTop: 20, borderRadius: 22,
                          backgroundColor: isDark ? '#141414' : '#FFFFFF',
                          overflow: 'hidden', borderWidth: 1,
                          borderColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)',
                          shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: isDark ? 0.3 : 0.05, shadowRadius: 12,
                        }}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }}>
                          <Text style={{ fontSize: 14, color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)', fontWeight: '500' }}>From</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{ width: 14, height: 14, borderRadius: 5, backgroundColor: '#CBFFBC', alignItems: 'center', justifyContent: 'center' }}>
                              {/* <Text style={{ fontSize: 8, fontWeight: '800', color: '#204A14' }}>{(user?.zyppId ?? 'Z').charAt(0).toUpperCase()}</Text> */}
                            </View>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: isDark ? 'white' : 'black' }}>{user?.zyppId ?? '—'}</Text>
                          </View>
                        </View>

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }}>
                          <Text style={{ fontSize: 14, color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)', fontWeight: '500' }}>To</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{ width: 14, height: 14, borderRadius: 5, backgroundColor: theme === 'dark' ? 'rgba(203,255,188,0.18)' : 'rgba(203,15,188,0.18)' }} />
                            <Text style={{ fontSize: 14, fontWeight: '600', color: isDark ? 'white' : 'black' }}>{paymentDetails?.recipientId ?? '—'}</Text>
                          </View>
                        </View>

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }}>
                          <Text style={{ fontSize: 14, color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)', fontWeight: '500' }}>Network</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Image source={require('@/assets/images/sol-icon.png')} style={{ width: 17, height: 14 }} />
                            <Text style={{ fontSize: 14, fontWeight: '600', color: isDark ? 'white' : 'black' }}>Solana</Text>
                          </View>
                        </View>

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 }}>
                          <Text style={{ fontSize: 14, color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)', fontWeight: '500' }}>Fee</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Image source={require('@/assets/images/usdc-icon.png')} style={{ width: 17, height: 17 }} />
                            <Text style={{ fontSize: 14, fontWeight: '600', color: '#4ADE80' }}>$0.00  ·  Gasless</Text>
                          </View>
                        </View>
                      </Animated.View>

                      {/* Swipe button */}
                      <Animated.View
                        entering={FadeInUp.delay(180).duration(320).springify()}
                        style={{ position: 'absolute', bottom: insets.bottom + 32, left: 16, right: 16 }}
                      >
                        <SwipeToPay
                          onSwipeComplete={() => {
                            setPin('');
                            setShowPinInModal(true);
                          }}
                          isLoading={isSigning}
                          isDark={isDark}
                          disabled={isAmountInvalid}
                        />
                      </Animated.View>
                    </View>
                  </TouchableWithoutFeedback>
                </Animated.View>
              )}

            </View>
          </GestureHandlerRootView>
        </Modal>

      </View>

    </View>
  )
}

export default Send
