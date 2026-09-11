import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { View, Text as NativeText, Image, TouchableOpacity, ScrollView, Share, Alert, Modal, StyleSheet, ActivityIndicator, Keyboard, TouchableWithoutFeedback } from 'react-native'
import React, { useState, useEffect, useRef, useMemo } from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { CopyIcon, Share2Icon, CopyCheck, RefreshCwIcon, ScanIcon, X, ChevronLeft, ScanBarcode, ScanLine, Copy, ClipboardCopy, Lock } from 'lucide-react-native';
import Animated, {
  FadeInDown,
  ZoomIn,
  FadeInUp,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
  interpolate
} from 'react-native-reanimated';
import PinInput from '@/components/ui/pin-input';
import { Transaction } from '@/types/transaction';
import { useUserStore } from '@/store/useUserStore';
import QRCodeStyled from 'react-native-qrcode-styled';
import * as Clipboard from 'expo-clipboard';
import { QRPayloadType, ReceivePayload, TransactionPayload } from '@/types/qr';
import { Buffer } from 'buffer';
import { CameraView, Camera, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import { decompactTransaction, verifyBeforeAccept, acceptIncomingTransaction, compactTransaction } from '@/backend/transaction';
import ZyppQR from '@/components/ui/zypp-qr';
import { router } from 'expo-router';
import ViewShot, { captureRef } from 'react-native-view-shot';
import QRCode from 'react-native-qrcode-svg';

const Receive = () => {
  const theme = useColorScheme();
  const isDark = theme === 'dark';
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useUserStore();
  const [refreshing, setRefreshing] = useState(false);
  const shareCardRef = useRef<any>(null);

  // Scanner state
  const [permission, requestPermission] = useCameraPermissions();
  const [showScanner, setShowScanner] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  // Accept state (shown inside scanner modal)
  const [pendingTx, setPendingTx] = useState<Transaction | null>(null);
  const [acceptPin, setAcceptPin] = useState('');
  const [isAccepting, setIsAccepting] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  
  // Generate real ReceivePayload
  const [qrData, setQrData] = useState<string>('');
  const [qrReady, setQrReady] = useState(false);

  const pendingQrData = useMemo(() => {
    if (!pendingTx) return null;
    try {
      const payload: TransactionPayload = {
        t: QRPayloadType.TRANSACTION,
        h: pendingTx.id,
        tx: compactTransaction(pendingTx),
        v: 1,
      };
      return `zypp.pay/t/${Buffer.from(JSON.stringify(payload)).toString('base64')}`;
    } catch {
      return null;
    }
  }, [pendingTx]);

  // Scanner Animation Values
  const scanLinePos = useSharedValue(0.5);

  useEffect(() => {
    scanLinePos.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
  }, [scanLinePos]);

  const animatedLineTopStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateY: interpolate(scanLinePos.value, [0, 1], [140, 0]) },
        { scaleX: interpolate(scanLinePos.value, [0, 1], [0.8, 1.2]) }
      ],
      opacity: interpolate(scanLinePos.value, [0, 1], [0.3, 0.8])
    };
  });

  const animatedLineBottomStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateY: interpolate(scanLinePos.value, [0, 1], [140, 280]) },
        { scaleX: interpolate(scanLinePos.value, [0, 1], [0.8, 1.2]) }
      ],
      opacity: interpolate(scanLinePos.value, [0, 1], [0.3, 0.8])
    };
  });


  useEffect(() => {
    const timer = setTimeout(() => setQrReady(true), 500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (user) {
      const payload: ReceivePayload = {
        t: QRPayloadType.RECEIVE,
        u: {
          p: user.id,
          z: user.zyppId,
          n: 1, // Devnet
          v: 1
        }
      };
      const base64 = Buffer.from(JSON.stringify(payload)).toString('base64');
      setQrData(`zypp.pay/r/${base64}`);
    }
  }, [user]);

  const handleCopy = async () => {
    if (user?.id) {
      await Clipboard.setStringAsync(user.id);
      Alert.alert("Copied", "Wallet address copied to clipboard!");
    }
  };

  const handleShare = async () => {
    try {
      await new Promise(resolve => setTimeout(resolve, 100));
      const uri = await captureRef(shareCardRef, { format: 'png', quality: 1 });
      await Share.share({ url: uri, message: `Pay me on Zypp Pay` });
    } catch (e) {
      console.error('[Share] Failed:', e);
      await Share.share({ message: `Pay me on Zypp: ${qrData}` });
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshUser();
    } finally {
      setRefreshing(false);
    }
  };

  const playScanSound = async () => {
    try {
      const { sound } = await Audio.Sound.createAsync(
        require('@/assets/sounds/ping-for-scan.mp3')
      );
      await sound.playAsync();
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync();
        }
      });
    } catch (error) {
      console.log('Error playing sound:', error);
    }
  };

  const handleUploadFromPhotos = async () => {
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
        Alert.alert('No QR Found', 'Could not detect a Proof of Payment QR code in this image.');
        return;
      }

      setTimeout(() => handleBarCodeScanned({ data: found[0].data }), 500);
    } catch (e) {
      Alert.alert('Error', (e as Error).message);
    }
  };

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scanned) return;

    try {
      // 1. Validate Zypp URI format: zypp.pay/t/<base64>
      if (!data.startsWith('zypp.pay/t/')) {
        Alert.alert('Invalid QR', 'This is not a Zypp Proof of Payment QR. Ask the sender to open their payment receipt and show you that QR code.');
        return;
      }

      setScanned(true);
      playScanSound();
      setIsVerifying(true);

      // 2. Decode Payload
      const base64Data = data.replace('zypp.pay/t/', '');
      const jsonStr = Buffer.from(base64Data, 'base64').toString('utf-8');
      const payload = JSON.parse(jsonStr) as TransactionPayload;

      if (payload.t !== QRPayloadType.TRANSACTION) {
        throw new Error('Invalid payload type');
      }

      // 3. Decompact and Verify
      const tx = await decompactTransaction(payload.tx);
      tx.id = payload.h;
      console.log(tx)

      const isValid = await verifyBeforeAccept(tx);
      if (!isValid) {
        throw new Error('Invalid transaction signature or duplicate');
      }

      // 4. Verified — stay in scanner modal, swap to PIN view
      setPendingTx(tx);

    } catch (error) {
      console.error('[Receiver] Error:', error);
      Alert.alert('Verification Failed', (error as Error).message);
      setScanned(false);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleAccept = async (pin: string) => {
    if (!pendingTx) return;
    setIsAccepting(true);
    try {
      await acceptIncomingTransaction(pendingTx, pin);
      setShowReceipt(true);
      refreshUser();
    } catch (error) {
      Alert.alert('Failed', (error as Error).message);
      setAcceptPin('');
    } finally {
      setIsAccepting(false);
    }
  };

  const resetAcceptModal = () => {
    setShowScanner(false);
    setShowReceipt(false);
    setPendingTx(null);
    setAcceptPin('');
    setIsAccepting(false);
    setScanned(false);
  };

  return (
    <SafeAreaView className={cn('relative bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1')} edges={['top']}>
      <View className='absolute left-0 right-0 top-0 bottom-0'>
        {isDark ?
          <Image source={require('@/assets/images/bottom-gradient-dark.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" /> :
          <Image source={require('@/assets/images/bottom-gradient.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" />
        }
      </View>

            {/* Header */}
            <Animated.View
        entering={FadeInDown.duration(320).springify()}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)', alignItems: 'center', justifyContent: 'center' }}
        >
          <ChevronLeft size={20} color={isDark ? 'white' : 'black'} />
        </TouchableOpacity>
        <Text className="text-xl text-center font-semibold tracking-tight">{user?.zyppId || 'guest.zypp'}</Text>

        <TouchableOpacity
          onPress={() => setShowScanner(true)}
          style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)', alignItems: 'center', justifyContent: 'center' }}
        >
          <ScanLine size={20} color={isDark ? 'white' : 'black'} />
        </TouchableOpacity>
      </Animated.View>

      <ScrollView
        className="flex-1 px-6"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ alignItems: 'center', justifyContent: 'center', flexGrow: 1 }}
      >

         {/* Username Section */}
         <Animated.View
          entering={FadeInDown.delay(200).duration(600).springify()}
          className="items-center mb-12 px-10"
        >
          <TouchableOpacity className="mt-2 bg-[#ecebeb] dark:bg-[#171c17] px-4 py-2 rounded-full flex flex-row items-center justify-center" onPress={handleCopy}>
            <Text
              className="text-[13px] font-semibold text-center font-mono opacity-80 text-black dark:text-white/70"
              numberOfLines={1}
              ellipsizeMode="middle"
            >
              {user?.id
                ? `${user.id.slice(0, 6)}...${user.id.slice(-5)}`
                : 'Generating address...'}
            </Text>
            <Copy size={14} strokeWidth={2.4} color={isDark ? "#fff" : "#222"} style={{ marginLeft: 8, opacity: 0.85 }} />
       
            
          </TouchableOpacity>
        </Animated.View>
   

        {/* QR Code Section */}
        <Animated.View
          entering={ZoomIn.duration(800).springify()}
          className="bg-white p-5 rounded-[33px] shadow-2xl items-center justify-center mb-10"
          style={{
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 20 },
            shadowOpacity: 0.15,
            shadowRadius: 30,
            elevation: 10,
          }}
        >
          {qrReady && qrData ? (
            <QRCodeStyled
              data={qrData}
              size={260}
              pieceScale={0.8}
              pieceCornerType="rounded"
              pieceBorderRadius={2.9}
              color="#000000"
              {...({ errorCorrectionLevel: 'A' } as any)}
              outerEyesOptions={{ borderRadius: 16.5 }}
              innerEyesOptions={{ borderRadius: 7.5 }}
              logo={{
                href: require('@/assets/images/qr-zypp.png'),
                padding: 6,
                scale: 1.3,
              }}
            />
          ) : (
            <View style={{ width: 260, height: 260, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="large" color="rgba(0,0,0,0.35)" />
            </View>
          )}
        </Animated.View>

 
        <Animated.View
          entering={FadeInUp.delay(400).duration(600).springify()}
          className="flex-row gap-6 items-center"
        >

        <TouchableOpacity
                          onPress={handleShare}
                          style={{ paddingVertical: 12, paddingHorizontal: 36, borderRadius: 999, backgroundColor: isDark ? 'white' : 'black' }}
                          className="rounded-full"
                        >
                          <NativeText style={{ fontSize: 15, fontWeight: '600', color: isDark ? 'black' : 'white' }}>Share</NativeText>
                        </TouchableOpacity>
        </Animated.View>

        <View className="h-20" />
      </ScrollView>

      {/* Proof of Payment Scanner Modal */}
      <Modal
        visible={showScanner}
        transparent={true}
        animationType="slide"
        onRequestClose={() => { if (!isAccepting) resetAcceptModal(); }}
      >
        <View className="flex-1 bg-black">
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
            barcodeScannerSettings={{
              barcodeTypes: ['qr'],
            }}
          />

          {/* Scanner Overlay */}
          <View className="flex-1 items-center justify-center">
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
              <View className="absolute top-0 left-0 w-12 h-12 border-t-4 border-l-4 border-white/30 rounded-tl-[32px]" />
              <View className="absolute top-0 right-0 w-12 h-12 border-t-4 border-r-4 border-white/30 rounded-tr-[32px]" />
              <View className="absolute bottom-0 left-0 w-12 h-12 border-b-4 border-l-4 border-white/30 rounded-bl-[32px]" />
              <View className="absolute bottom-0 right-0 w-12 h-12 border-b-4 border-r-4 border-white/30 rounded-br-[32px]" />
            </View>
            <Text className="text-white/80 font-semibold text-lg tracking-tight mt-10 text-center px-10">
              Scan the Sender&apos;s Proof of Payment QR
            </Text>

            <TouchableOpacity
              onPress={handleUploadFromPhotos}
              activeOpacity={0.7}
              style={{ marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 16 }}
            >
              <ClipboardCopy size={16} color="white" />
              <Text className="text-white font-semibold text-sm">Upload from Photos</Text>
            </TouchableOpacity>
          </View>

          {/* Close Button */}
          <TouchableOpacity
            onPress={() => setShowScanner(false)}
            className="absolute top-14 right-6 w-12 h-12 rounded-full bg-black/50 items-center justify-center"
          >
            <X size={24} color="white" />
          </TouchableOpacity>

          {isVerifying && (
            <View className="absolute inset-0 bg-black/60 items-center justify-center">
              <View className="bg-white p-8 rounded-[32px] items-center">
                <RefreshCwIcon size={40} color="black" className="animate-spin mb-4" />
                <Text className="text-black font-bold text-lg">Verifying Proof...</Text>
              </View>
            </View>
          )}

          {/* Accepting spinner — shown after PIN */}
          {isAccepting && (
            <Animated.View
              entering={FadeIn.duration(220)}
              style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }]}
            >
              <ActivityIndicator size="large" color={isDark ? '#C8F0FF' : 'black'} />
              <NativeText style={{ fontSize: 20, fontWeight: '700', color: isDark ? 'white' : 'black', letterSpacing: -0.4, marginTop: 20 }}>Processing</NativeText>
              <NativeText style={{ fontSize: 13, color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)', fontWeight: '500', marginTop: 6 }}>
                Accepting payment
              </NativeText>
            </Animated.View>
          )}

          {/* Receipt */}
          {!isAccepting && showReceipt && pendingTx && (
            <Animated.View
              entering={FadeIn.duration(320)}
              style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }]}
            >
              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 88 }}
                showsVerticalScrollIndicator={false}
              >
                <Animated.View
                  entering={FadeInDown.delay(80).duration(400).springify()}
                  style={{
                    borderRadius: 32, overflow: 'hidden',
                    backgroundColor: isDark ? '#1C1C1C' : '#FFFFFF',
                    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
                    shadowOpacity: isDark ? 0.5 : 0.1, shadowRadius: 24,
                  }}
                >
                  {/* Blue header */}
                  <View style={{ backgroundColor: '#C8F0FF', alignItems: 'center', paddingTop: 28, paddingBottom: 28, paddingHorizontal: 24 }}>
                    <NativeText style={{ fontSize: 10, fontWeight: '700', letterSpacing: 1.6, color: 'rgba(5,20,31,0.5)', textTransform: 'uppercase', marginBottom: 20 }}>
                      Payment Received
                    </NativeText>
                    {pendingQrData && (
                      <View style={{ backgroundColor: 'white', borderRadius: 20, padding: 12 }}>
                         <QRCode
                  value={qrData}
                  size={180}
                  color="black"
                  backgroundColor="white"
                  logo={require('@/assets/images/qr-zypp.png')}
                  logoSize={23}
                  logoBackgroundColor="white"
                  logoMargin={3}
                  logoBorderRadius={2}
                />
                      </View>
                    )}
                    <NativeText style={{ fontSize: 30, fontWeight: '800', color: '#051429', marginTop: 20, letterSpacing: -1, fontFamily: 'ui-rounded' }}>
                      +${pendingTx.amount.toFixed(2)} USDC
                    </NativeText>
                    <NativeText style={{ fontSize: 13, color: 'rgba(5,20,31,0.5)', fontWeight: '600', marginTop: 4 }}>
                      from {pendingTx.metadata?.senderZyppId ?? `${pendingTx.sender.slice(0, 6)}...${pendingTx.sender.slice(-4)}`}
                    </NativeText>
                  </View>

                  {/* Status row */}
                  <View style={{
                    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
                    paddingVertical: 11,
                    backgroundColor: 'rgba(74,222,128,0.08)',
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                  }}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' }} />
                    <NativeText style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: '#4ADE80' }}>Accepted</NativeText>
                  </View>

                  {/* Detail rows */}
                  <View style={{ paddingHorizontal: 20, paddingVertical: 4 }}>
                    {[
                      { label: 'From', value: pendingTx.metadata?.senderZyppId ?? `${pendingTx.sender.slice(0, 6)}...${pendingTx.sender.slice(-4)}` },
                      { label: 'Amount', value: `$${pendingTx.amount.toFixed(2)} USDC` },
                      { label: 'Fee', value: '$0.00 · Gasless' },
                      { label: 'Network', value: 'Solana' },
                    ].map((row, i, arr) => (
                      <View
                        key={row.label}
                        style={{
                          flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
                          paddingVertical: 13,
                          borderBottomWidth: i < arr.length - 1 ? StyleSheet.hairlineWidth : 0,
                          borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                        }}
                      >
                        <NativeText style={{ fontSize: 13, color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.38)', fontWeight: '500' }}>
                          {row.label}
                        </NativeText>
                        <NativeText style={{ fontSize: 13, fontWeight: '600', color: row.label === 'Fee' ? '#4ADE80' : (isDark ? 'white' : 'black') }}>
                          {row.value}
                        </NativeText>
                      </View>
                    ))}
                  </View>
                </Animated.View>
              </ScrollView>

              {/* Done button */}
              <Animated.View
                entering={FadeInUp.delay(160).duration(320).springify()}
                style={{ position: 'absolute', bottom: insets.bottom + 16, left: 16, right: 16 }}
              >
                <TouchableOpacity
                  onPress={resetAcceptModal}
                  style={{ backgroundColor: isDark ? '#7CBB6B' : 'black', height: 48, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}
                >
                  <NativeText style={{ fontSize: 17, fontWeight: '700', color: isDark ? '#204A14' : 'white', fontFamily: 'ui-rounded' }}>Done</NativeText>
                </TouchableOpacity>
              </Animated.View>
            </Animated.View>
          )}

          {/* PIN entry */}
          {!isAccepting && !showReceipt && !!pendingTx && (
            <Animated.View
              entering={FadeIn.duration(260)}
              style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#0A0A0A' : '#F8F8F8' }]}
            >
              <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                <View style={{ flex: 1 }}>
                  <View style={{ flex: 1, alignItems: 'center', paddingTop: insets.top + 100, paddingHorizontal: 32 }}>
                    <Animated.View
                      entering={FadeInDown.delay(60).duration(300).springify()}
                      style={{ width: 63, height: 63, borderRadius: 28, backgroundColor: '#B8E8FF', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Lock size={30} strokeWidth={2.3} color="#05203A" />
                    </Animated.View>

                    <Animated.View entering={FadeInDown.delay(100).duration(300).springify()} style={{ alignItems: 'center', marginBottom: 6, marginTop: 20 }}>
                      <NativeText style={{ fontSize: 26, fontWeight: '700', color: isDark ? 'white' : 'black', letterSpacing: -0.6, textAlign: 'center' }}>
                        Enter your PIN
                      </NativeText>
                    </Animated.View>

                    <Animated.View entering={FadeInDown.delay(130).duration(300).springify()} style={{ alignItems: 'center', marginBottom: 48 }}>
                      <NativeText style={{ fontSize: 14, color: isDark ? 'rgba(255,255,255,0.38)' : 'rgba(0,0,0,0.38)', fontWeight: '500', textAlign: 'center', lineHeight: 21 }}>
                        +${pendingTx?.amount.toFixed(2)} USDC  ·  {pendingTx?.metadata?.senderZyppId ?? 'Unknown'}
                      </NativeText>
                    </Animated.View>

                    <Animated.View entering={FadeInDown.delay(160).duration(300).springify()}>
                      <PinInput
                        length={4}
                        value={acceptPin}
                        onChange={setAcceptPin}
                        onComplete={async (pin) => {
                          setAcceptPin('');
                          await handleAccept(pin);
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
                      onPress={resetAcceptModal}
                      style={{ paddingVertical: 12, paddingHorizontal: 36, borderRadius: 999, backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)' }}
                    >
                      <NativeText style={{ fontSize: 15, fontWeight: '600', color: isDark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.7)' }}>Cancel</NativeText>
                    </TouchableOpacity>
                  </Animated.View>
                </View>
              </TouchableWithoutFeedback>
            </Animated.View>
          )}
        </View>
      </Modal>

      {/* Off-screen share card — captured by ViewShot */}
      <View style={{ position: 'absolute', top: 0, left: 0, opacity: 0 }} pointerEvents="none">
        <ViewShot ref={shareCardRef} options={{ format: 'png', quality: 1 }}>
          <View style={{ width: 400, height: 530 }}>
            <Image
              source={require('@/assets/images/zypp-tag-background.png')}
              style={{ position: 'absolute', width: 400, height: 530 }}
              resizeMode="cover"
            />
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 }}>
              <NativeText style={{ fontSize: 40, fontWeight: '800', color: '#0A1F05', opacity: 0.83, fontFamily: 'avatar', letterSpacing: -0.5 }}>
                {user?.zyppId}
              </NativeText>
              <NativeText style={{ fontSize: 18, fontWeight: '600', color: '#0A1F05', marginTop: 4, marginBottom: 28 }}>
                Scan to zypp me USDC!
              </NativeText>
              {qrData ? (
                <View style={{ backgroundColor: 'white', borderRadius: 24, padding: 16 }}>
                  <QRCodeStyled
                    data={qrData}
                    size={300}
                    pieceScale={0.8}
                    pieceCornerType="rounded"
                    pieceBorderRadius={2.9}
                    color="#000000"
                    {...({ errorCorrectionLevel: 'Q' } as any)}
                    outerEyesOptions={{ borderRadius: 19.5 }}
                    innerEyesOptions={{ borderRadius: 8 }}
                    logo={{
                      href: require('@/assets/images/qr-zypp.png'),
                      padding: 6,
                      scale: 1.3,
                    }}
                  />
                </View>
              ) : null}
            </View>
          </View>
        </ViewShot>
      </View>
    </SafeAreaView>
  )
}

export default Receive
