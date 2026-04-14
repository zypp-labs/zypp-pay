import { SafeAreaView } from 'react-native-safe-area-context'
import { View, Image, TouchableOpacity, ScrollView, Share, Alert, Modal, StyleSheet } from 'react-native'
import React, { useState, useRef, useEffect } from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { CopyIcon, Share2Icon, RefreshCwIcon, ScanIcon, X } from 'lucide-react-native';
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
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import { QRPayloadType, ReceivePayload, TransactionPayload } from '@/types/qr';
import { Buffer } from 'buffer';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Audio } from 'expo-av';
import { decompactTransaction, verifyBeforeAccept, acceptIncomingTransaction } from '@/backend/transaction';

const Receive = () => {
  const theme = useColorScheme();
  const isDark = theme === 'dark';
  const { user, refreshUser } = useUserStore();
  const [refreshing, setRefreshing] = useState(false);
  const qrRef = useRef<any>(null);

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
      Alert.alert("Copied", "Public key copied to clipboard!");
    }
  };

  const handleShare = async () => {
    if (!qrRef.current) {
      // Fallback if ref is not ready
      await Share.share({ message: `Pay me on Zypp: ${qrData}` });
      return;
    }

    try {
      // Convert QR to image (base64)
      qrRef.current.toDataURL(async (data: string) => {
        // Construct a data URL for the image
        const base64Data = `data:image/png;base64,${data}`;

        await Share.share({
          url: base64Data, // Some share sheets support data URLs
          message: `Pay me on Zypp: ${qrData}`,
        });
      });
    } catch (error) {
      console.error('[Receive] Share failed:', error);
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

      <ScrollView
        className="flex-1 px-6"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ alignItems: 'center', justifyContent: 'center', flexGrow: 1 }}
      >
        {/* QR Code Section */}
        <Animated.View
          entering={ZoomIn.duration(800).springify()}
          className="bg-white p-8 rounded-[48px] shadow-2xl items-center justify-center mb-10"
          style={{
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 20 },
            shadowOpacity: 0.15,
            shadowRadius: 30,
            elevation: 10,
          }}
        >
          {qrData ? (
            <QRCode
              getRef={(c) => (qrRef.current = c)}
              value={qrData}
              size={240}
              color="black"
              backgroundColor="white"
              logo={require('@/assets/images/qr-zypp.png')}
              logoSize={50}
              logoBackgroundColor='white'
              logoMargin={10}
              logoBorderRadius={5}
            />
          ) : (
            <View className="w-[240px] h-[240px] items-center justify-center">
              <RefreshCwIcon size={40} color="black" className="opacity-10 animate-spin" />
            </View>
          )}
        </Animated.View>

        {/* Username Section */}
        <Animated.View
          entering={FadeInDown.delay(200).duration(600).springify()}
          className="items-center mb-12 px-10"
        >
          <Text className="text-3xl text-center font-semibold tracking-tight">{user?.zyppId || 'guest.zypp'}</Text>
          <View className="mt-2 bg-black/5 dark:bg-white/5 px-4 py-2 rounded-2xl border border-black/5 dark:border-white/5">
            <Text
              className="text-[13px] text-center font-mono opacity-80 text-black dark:text-white"
              numberOfLines={1}
              ellipsizeMode="middle"
            >
              {user?.id || 'Generating address...'}
            </Text>
          </View>
        </Animated.View>

        {/* Action Buttons Section */}
        <Animated.View
          entering={FadeInUp.delay(400).duration(600).springify()}
          className="flex-row gap-6 items-center"
        >
          {/* Share Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleShare}
            className="w-16 h-16 rounded-3xl bg-white dark:bg-[#1A1A1A] items-center justify-center shadow-lg"
          >
            <Share2Icon size={24} color={isDark ? "white" : "black"} strokeWidth={2.5} />
          </TouchableOpacity>

          {/* Copy Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleCopy}
            className="w-20 h-20 rounded-[28px] bg-black dark:bg-white items-center justify-center shadow-xl"
          >
            <CopyIcon size={32} color={isDark ? "black" : "white"} strokeWidth={2.5} />
          </TouchableOpacity>

          {/* Scan Proof Button */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setShowScanner(true)}
            className="w-16 h-16 rounded-3xl bg-[#CBFFBC] items-center justify-center shadow-lg"
          >
            <ScanIcon size={24} color="#204A14" strokeWidth={2.5} />
          </TouchableOpacity>
        </Animated.View>

        <TouchableOpacity
          onPress={handleRefresh}
          disabled={refreshing}
          className="mt-12 flex-row items-center gap-2 opacity-40"
        >
          <RefreshCwIcon size={16} color={isDark ? "white" : "black"} />
          <Text className="font-semibold">Refresh Balance</Text>
        </TouchableOpacity>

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
            <Text className="text-white font-bold text-xl mt-10 text-center px-10">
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
    </SafeAreaView>
  )
}

export default Receive
