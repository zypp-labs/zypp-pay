import { SafeAreaView } from 'react-native-safe-area-context'
import { View, Text as NativeText, Image, TouchableOpacity, ScrollView, Share, Alert, Modal, StyleSheet } from 'react-native'
import React, { useState, useEffect, useRef } from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { CopyIcon, Share2Icon, CopyCheck, RefreshCwIcon, ScanIcon, X, ChevronLeft, ScanBarcode, ScanLine, Copy, ClipboardCopy } from 'lucide-react-native';
import Animated, {
  FadeInDown,
  ZoomIn,
  FadeInUp,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
  interpolate
} from 'react-native-reanimated';
import { useUserStore } from '@/store/useUserStore';
import ZyppQR from '@/components/ui/zypp-qr';
import * as Clipboard from 'expo-clipboard';
import { QRPayloadType, ReceivePayload, TransactionPayload } from '@/types/qr';
import { Buffer } from 'buffer';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Audio } from 'expo-av';
import { decompactTransaction, verifyBeforeAccept, acceptIncomingTransaction } from '@/backend/transaction';
import { router } from 'expo-router';
import ViewShot, { captureRef } from 'react-native-view-shot';

const Receive = () => {
  const theme = useColorScheme();
  const isDark = theme === 'dark';
  const { user, refreshUser } = useUserStore();
  const [refreshing, setRefreshing] = useState(false);
  const shareCardRef = useRef<any>(null);

  // Scanner state
  const [permission, requestPermission] = useCameraPermissions();
  const [showScanner, setShowScanner] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  // Scanner Animation Values
  const scanLinePos = useSharedValue(0.5);

  useEffect(() => {
    scanLinePos.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
  }, []);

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

  // Generate real ReceivePayload
  const [qrData, setQrData] = useState<string>('');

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

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scanned) return;

    try {
      // 1. Validate Zypp URI format: zypp.pay/t/<base64>
      if (!data.startsWith('zypp.pay/t/')) {
        console.warn('[Receiver] Invalid QR format (Expected Proof of Payment)');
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
      tx.id = payload.h; // Ensure ID matches payload hash

      const isValid = await verifyBeforeAccept(tx);
      if (!isValid) {
        throw new Error('Invalid transaction signature or duplicate');
      }

      // 4. Accept and Witness
      await acceptIncomingTransaction(tx);

      Alert.alert(
        "Payment Received",
        `Successfully received ${tx.amount.toFixed(2)} USDC from ${tx.sender.substring(0, 4)}...`,
        [{
          text: "Great", onPress: () => {
            setShowScanner(false);
            setScanned(false);
            refreshUser();
          }
        }]
      );

    } catch (error) {
      console.error('[Receiver] Error:', error);
      Alert.alert('Verification Failed', (error as Error).message);
      setScanned(false);
    } finally {
      setIsVerifying(false);
    }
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
          {qrData ? (
            <ZyppQR data={qrData} size={260} />
          ) : (
            <View className="w-[240px] h-[240px] items-center justify-center">
              <RefreshCwIcon size={40} color="black" className="opacity-10 animate-spin" />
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
        onRequestClose={() => setShowScanner(false)}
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
                  <ZyppQR data={qrData} size={300} />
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
