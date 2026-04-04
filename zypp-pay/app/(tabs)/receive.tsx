import { SafeAreaView } from 'react-native-safe-area-context'
import { View, Image, TouchableOpacity, ScrollView } from 'react-native'
import React from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { EditIcon, CopyIcon } from 'lucide-react-native';

const Receive = () => {
  const theme = useColorScheme();
  const isDark = theme === 'dark';

  return (
    <SafeAreaView className={cn('relative bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1')} edges={['bottom']}>
      <View className='absolute left-0 right-0 top-0 bottom-0'>
        {isDark ?
          <Image source={require('@/assets/images/bottom-gradient-dark.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" /> :
          <Image source={require('@/assets/images/bottom-gradient.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" />
        }
      </View>

      {/* Top View (Upside down bottom sheet) */}
      <View className="bg-[#FFFFFF] dark:bg-[#121212] pt-[70px] pb-8 px-6 rounded-b-[24px]">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-[#A3A3A3] text-lg font-medium">Balance</Text>
            <Text className="text-black dark:text-white text-3xl font-semibold tracking-tighter mt-1">$63.67</Text>
          </View>

          {/* Avatar Component from Wallet */}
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
      </View>

      <ScrollView className="flex-1 px-6" showsVerticalScrollIndicator={false}>
        <View className="mt-10">
          <Text className="text-3xl font-medium tracking-tighter">Receive</Text>
          <Text className="text-black/60 font-medium dark:text-[#A3A3A3] text-md mt-2 tracking-tight leading-tight">
            Share your Zypp ID or your QR code to receive tokens.
          </Text>
        </View>

        {/* Zypp ID Card */}
        <View className="mt-10 bg-white dark:bg-[#CBFFBC] px-5 pl-6 py-3 rounded-[24px] flex-row items-center justify-between">
          <Text className="text-black dark:text-[#16853A] text-xl font-semibold">joshua.zypp</Text>
          <TouchableOpacity className="flex-row items-center bg-white/20 px-4 py-2 rounded-full border border-[#16853A]">
            <Text className="text-[#16853A] font-semibold mr-2">Edit</Text>
            <Image source={require('@/assets/icons/edit-dark.png')} className="w-4 h-4 tint-[#16853A]" style={{ tintColor: '#16853A' }} />
          </TouchableOpacity>
        </View>

        {/* QR Code Card */}
        <View className="mt-4 bg-white dark:bg-[#CBFFBC] px-5 pl-6 py-3 rounded-[32px]">
          <View className="flex-row items-center justify-between mb-6">
            <Text className="text-black dark:text-[#16853A] text-xl font-bold">Your QR Code</Text>
            <TouchableOpacity className="flex-row items-center bg-white/20 px-4 py-2 rounded-full border border-[#16853A]">
              <Text className="text-[#16853A] font-semibold mr-2">Copy QR Code</Text>
              <Image source={require('@/assets/icons/edit-dark.png')} className="w-4 h-4 tint-[#16853A]" style={{ tintColor: '#16853A' }} />
            </TouchableOpacity>
          </View>

          <View className="bg-white p-4 rounded-[24px] items-center justify-center aspect-square w-full">
            <Image
              source={require('@/assets/images/qr-code.jpg')}
              className="w-full h-full"
              resizeMode="contain"
            />
          </View>
        </View>

        <View className="h-40" />
      </ScrollView>
    </SafeAreaView>
  )
}

export default Receive
