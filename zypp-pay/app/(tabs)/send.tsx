import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { View, Image, TouchableOpacity, Dimensions, Modal, TextInput, KeyboardAvoidingView, Platform, Text as RNText } from 'react-native'
import React, { useState, useEffect } from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { BlurView } from 'expo-blur';
import { WalletIcon, ChevronsRight } from 'lucide-react-native';

const { width, height } = Dimensions.get('window');

const Send = () => {
  const insets = useSafeAreaInsets();
  const theme = useColorScheme();
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<'scan' | 'manual'>('scan');
  const [showManualModal, setShowManualModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false); // Changed to false by default
  const [amount, setAmount] = useState('');

  const availableBalance = 63.67;
  const numericAmount = parseFloat(amount) || 0;
  const isValid = numericAmount > 0 && numericAmount <= availableBalance;
  const isOverBalance = numericAmount > availableBalance;

  const handleBg = isValid
    ? (isDark ? '#36A119' : '#45CF1F')
    : (isDark ? 'rgba(255,255,255,0.1)' : '#939393');

  useEffect(() => {
    if (activeTab === 'manual') {
      setShowManualModal(true);
    } else {
      setShowManualModal(false);
      // Removed the auto-trigger for payment modal here to avoid infinite loops if it's the cause
    }
  }, [activeTab]);

  return (
    <View className="flex-1 bg-black">
      {/* Background Image */}
      <View className="absolute inset-0">
        <Image
          source={require('@/assets/images/scan-image.png')}
          className="w-full h-full"
          resizeMode="cover"
        />
      </View>

      <View style={{ flex: 1, paddingBottom: insets.bottom }}>
        {/* Top View (Upside down bottom sheet) */}
        <BlurView
          intensity={isDark ? 40 : 40}
          tint={isDark ? "dark" : "dark"}
          className="pt-[60px] pb-6 px-6 rounded-b-[32px] overflow-hidden"
        >
          <View className="flex-row items-center justify-between mb-6">
            <View>
              <Text className="text-[#c8c8c8] text-md font-medium">Balance</Text>
              <Text className="text-white text-3xl font-semibold tracking-tighter mt-0.5">$63.67</Text>
            </View>

            {/* Avatar Component */}
            <View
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
                <Text style={{ fontFamily: 'avatar' }} className="text-[#204A14] font-avatar text-xl mt-1">j.z</Text>
              </View>
            </View>
          </View>

          {/* Tab Switcher */}
          <View className="flex-row bg-black/20 p-1 rounded-[20px] border border-white/5">
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setActiveTab('scan')}
              style={activeTab === 'scan' ? { backgroundColor: '#CBFFBC' } : { backgroundColor: 'transparent' }}
              className="flex-1 py-3 rounded-[16px] items-center justify-center"
            >
              <Text className={cn(
                "font-semibold text-lg tracking-tighter",
                activeTab === 'scan' ? "text-[#204A14]" : "text-white/60"
              )}>Scan to pay</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setActiveTab('manual')}
              style={activeTab === 'manual' ? { backgroundColor: '#CBFFBC' } : { backgroundColor: 'transparent' }}
              className="flex-1 py-3 rounded-[16px] items-center justify-center"
            >
              <Text className={cn(
                "font-semibold text-lg tracking-tighter",
                activeTab === 'manual' ? "text-[#204A14]" : "text-white/60"
              )}>Enter manually</Text>
            </TouchableOpacity>
          </View>
        </BlurView>

        {/* Scan Area Overlay */}
        <View className="flex-1 items-center justify-center">
          <View className="relative">
            {/* Scan Guide Box */}
            <View className="w-[280px] h-[280px] rounded-[40px] border-2 border-transparent relative">
              {/* Corner Guides */}
              <View className="absolute top-0 left-0 w-12 h-12 border-t-4 border-l-4 border-white rounded-tl-[32px]" />
              <View className="absolute top-0 right-0 w-12 h-12 border-t-4 border-r-4 border-white rounded-tr-[32px]" />
              <View className="absolute bottom-0 left-0 w-12 h-12 border-b-4 border-l-4 border-white rounded-bl-[32px]" />
              <View className="absolute bottom-0 right-0 w-12 h-12 border-b-4 border-r-4 border-white rounded-br-[32px]" />
            </View>
          </View>
        </View>

        {/* Manual Entry Modal */}
        <Modal
          visible={showManualModal}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setActiveTab('scan')}
        >
          <View className="flex-1 justify-end bg-black/80">
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => setActiveTab('scan')}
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

              {/* Input Field */}
              <View className={cn(
                "w-full rounded-[24px] p-5 mb-8 justify-center",
                isDark ? "bg-[#1A1A1A]" : "bg-[#F5F5F5]"
              )}>
                <TextInput
                  placeholder="Recipient Zypp ID"
                  placeholderTextColor={isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)"}
                  textAlignVertical="center"
                  className={cn(
                    "text-xl font-semibold text-center p-0",
                    isDark ? "text-white" : "text-black"
                  )}
                  defaultValue="floxy.zypp"
                />
              </View>

              {/* Avatar Preview */}
              <View className="items-center mb-12">
                <TouchableOpacity
                  activeOpacity={0.7}
                  className={cn(
                    "p-4 w-[200px] rounded-[32px] items-center justify-center border",
                    isDark ? "border-[#1A1A1A]" : "border-[#F5F5F5]"
                  )}
                  onPress={() => {
                    setShowManualModal(false);
                    setTimeout(() => setShowPaymentModal(true), 100);
                  }}
                >
                  <View
                    className="w-14 h-14 rounded-[16px] items-center justify-center bg-[#CBFFBC]"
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
                    <Text style={{ fontFamily: 'avatar' }} className="text-[#204A14] font-avatar text-2xl mt-1">f.z</Text>
                  </View>
                  <Text className={cn(
                    "text-xl font-bold mt-4",
                    isDark ? "text-white" : "text-black"
                  )}>floxy.zypp</Text>
                </TouchableOpacity>
              </View>

              {/* Footer */}
              <View className="items-center mb-4">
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

        {/* Payment Confirmation Modal */}
        <Modal
          visible={showPaymentModal}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setShowPaymentModal(false)}
        >
          <View className="flex-1 justify-end bg-black/80">
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => setShowPaymentModal(false)}
              className="flex-1"
            />
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              style={{
                borderTopLeftRadius: 40,
                borderTopRightRadius: 40,
                paddingHorizontal: 24,
                paddingTop: 8,
                paddingBottom: 40,
                backgroundColor: isDark ? '#0A0A0A' : '#FFFFFF'
              }}
            >
              {/* Handle */}
              <View style={{ alignItems: 'center', marginBottom: 24 }}>
                <View style={{ width: 48, height: 6, borderRadius: 3, backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#D1D5DB' }} />
              </View>

              {/* QR Payment Badge */}
              <View style={{ alignItems: 'center', marginBottom: 40 }}>
                <View style={{ backgroundColor: isDark ? '#253222' : '#CBFFBC', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 16 }}>
                  <RNText style={{ color: isDark ? '#6DB05B' : '#457837', fontWeight: '500', fontSize: 16, letterSpacing: -0.5 }}>Nearby • QR payment</RNText>
                </View>
              </View>

              {/* Recipient Avatar */}
              <View style={{ alignItems: 'center', marginBottom: 32 }}>
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#CBFFBC',
                    overflow: 'hidden'
                  }}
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
                  <RNText style={{ fontFamily: 'avatar', color: '#204A14', fontSize: 24, marginTop: 4 }}>f.z</RNText>
                </View>
                <RNText style={{
                  fontSize: 30,
                  fontWeight: '500',
                  marginTop: 16,
                  letterSpacing: -1,
                  color: isDark ? '#FFFFFF' : '#000000'
                }}>floxy.zypp</RNText>
              </View>

              {/* Amount Input Section */}
              <View className="items-center mb-10">
                <RNText style={{
                  color: '#A3A3A3',
                  width: '100%',
                  fontSize: 14,
                  fontWeight: '500',
                  marginBottom: 8,
                  textTransform: 'uppercase',
                  textAlign: 'center'
                }}>Enter Amount</RNText>
                <View className="flex-row items-center justify-center">
                  <TextInput
                    placeholder="0.00"
                    placeholderTextColor={isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.1)"}
                    keyboardType="numeric"
                    value={amount}
                    onChangeText={setAmount}
                    style={{
                      height: 80,
                      fontSize: 64,
                      fontWeight: '500',
                      letterSpacing: -2,
                      width: '100%',
                      textAlign: 'center',
                      color: isOverBalance ? '#EF4444' : (isDark ? '#FFFFFF' : '#000000')
                    }}
                  />
                </View>
                <View className="w-32 h-0.5 bg-gray-200 dark:bg-white/10 mt-" />
              </View>

              {/* Balance Available */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 40, paddingHorizontal: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <WalletIcon size={18} color={isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)"} />
                  <RNText style={{ fontSize: 16, fontWeight: '500', color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)' }}>Balance Available</RNText>
                </View>
                <RNText style={{ color: '#4ADE80', fontWeight: '600', fontSize: 16 }}>${availableBalance}</RNText>
              </View>

              {/* Swipe to Pay Button */}
              <TouchableOpacity
                activeOpacity={isValid ? 0.9 : 1}
                disabled={!isValid}
                style={{
                  width: '100%',
                  height: 74,
                  borderRadius: 24,
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 10,
                  backgroundColor: isDark ? '#1A1A1A' : isValid ? '#CBFFBC' : 'rgba(210,210,210,1)'
                }}
              >
                <View style={{
                  width: 70,
                  height: 64,
                  marginLeft: -4,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: handleBg,
                  overflow: 'hidden',
                  shadowColor: '#4ADE80',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: isValid ? 0.4 : 0,
                  shadowRadius: 8,
                  elevation: isValid ? 5 : 0
                }}>
                  {/* White Inset Shadow */}
                  <View
                    style={{
                      position: 'absolute',
                      top: -10,
                      left: -10,
                      right: -10,
                      bottom: -10,
                      borderRadius: 24,
                      borderWidth: 10,
                      borderColor: handleBg,
                      shadowColor: '#FFFFFF',
                      shadowOffset: { width: 0, height: 0 },
                      shadowOpacity: 0.7,
                      shadowRadius: 8,
                      elevation: 10,
                    }}
                  />
                  <ChevronsRight size={32} color={isValid ? "#FFFFFF" : (isDark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.2)")} />
                </View>
                <View style={{ flex: 1, alignItems: 'center', marginRight: 64 }}>
                  <RNText style={{
                    fontSize: 20,
                    fontWeight: '500',
                    letterSpacing: -0.5,
                    color: isValid ? '#4C9139' : (isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)')
                  }}>
                    {isValid ? "Swipe to pay" : "Not Valid"}
                  </RNText>
                </View>
              </TouchableOpacity>

              {/* Footer */}
              <View style={{ alignItems: 'center', marginTop: 40 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 16 }}>
                  <RNText style={{ fontSize: 14, fontWeight: '500', letterSpacing: -0.5, color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)' }}>
                    Payments Powered by
                  </RNText>
                  <Image
                    source={isDark ? require('@/assets/images/zypplabs-dark.png') : require('@/assets/images/zypplabs-light.png')}
                    style={{ width: 64, height: 20, marginTop: -2 }}
                    resizeMode="contain"
                  />
                </View>
              </View>
            </KeyboardAvoidingView>
          </View>
        </Modal>
      </View>
    </View>
  )
}

export default Send
