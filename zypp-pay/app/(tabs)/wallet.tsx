import { SafeAreaView } from 'react-native-safe-area-context'
import { View, Image, TouchableOpacity, ScrollView } from 'react-native'
import React from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { ChevronRightIcon } from 'lucide-react-native';

const Wallet = () => {
  const theme = useColorScheme();
  const isDark = theme === 'dark';

  const transactions = [
    { id: 1, type: 'send', target: 'floxy.zypp', date: 'Mar 3rd at 22:56', amount: '-$64.40', status: 'Pending' },
    { id: 2, type: 'receive', target: 'john.zypp', date: 'Mar 3rd at 22:56', amount: '+$34.40', status: 'Verified' },
    { id: 3, type: 'send', target: 'wells.zypp', date: 'Mar 3rd at 22:56', amount: '-$10.40', status: 'Verified' },
    { id: 4, type: 'receive', target: 'floxy.zypp', date: 'Mar 3rd at 22:56', amount: '+$100.00', status: 'Verified' },
  ];

  return (
    <SafeAreaView className={cn('relative bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1')} edges={['top']}>
      <View className='absolute left-0 right-0 top-0 bottom-0'>
        {isDark ?
          <Image source={require('@/assets/images/bottom-gradient-dark.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" /> :
          <Image source={require('@/assets/images/bottom-gradient.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" />
        }
      </View>

      <ScrollView className="flex-1 px-6" showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View className="flex-row items-center justify-between mt-4">
          <View className="flex-row items-center gap-1">
            <Text className="text-xl font-bold tracking-tight">joshua.zypp</Text>
            {isDark ? <Image source={require('@/assets/icons/edit-dark.png')} className="w-5 h-5" /> : <Image source={require('@/assets/icons/edit-light.png')} className="w-5 h-5" />}
          </View>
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
              style={{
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
              <Text style={{ fontFamily: 'avatar' }} className="text-[#204A14] font-avatar text-xl mt-1">j.z</Text>
            </View>
          </View>
        </View>

        {/* Title */}
        <View className="items-center mt-8">
          <Text className="text-lg font-semibold opacity-60">Wallet</Text>
        </View>

        {/* Balance */}
        <View className="items-center mt-10">
          <Text className="text-lg font-medium opacity-40">Total balance</Text>
          <Text className="text-[56px] font-medium tracking-tighter mt-1">$63.67</Text>
        </View>

        {/* Action Buttons */}
        <View className="flex-row gap-4 mt-12">
          <TouchableOpacity
            className="flex-1 flex-row items-center justify-center h-14 rounded-3xl bg-[#7CBB6B] dark:bg-[#253222] gap-2"
          >
            <Image source={require('@/assets/icons/pay-dark.png')} className="w-5 h-5 dark:tint-[#6BC054]" style={theme === "dark" ? { tintColor: '#6BC054' } : { tintColor: '#000' }} />
            <Text className="text-lg font-semibold text-black dark:text-[#6BC054]">Send</Text>
          </TouchableOpacity>
          <TouchableOpacity
            className="flex-1 flex-row items-center justify-center h-14 rounded-3xl bg-[#7CBB6B] dark:bg-[#253222] gap-2"
          >
            <Image source={require('@/assets/icons/receive-dark.png')} className="w-5 h-5 dark:tint-[#6BC054]" style={theme === "dark" ? { tintColor: '#6BC054' } : { tintColor: '#000' }} />
            <Text className="text-lg font-semibold text-black dark:text-[#6BC054]">Receive</Text>
          </TouchableOpacity>
        </View>

        {/* Transaction History Header */}
        <View className="flex-row items-center justify-between mt-16 mb-6">
          <Text className="text-xl font-semibold">Transaction History</Text>
          <TouchableOpacity className="flex-row items-center gap-1">
            <Text className="text-[#4ADE80] font-semibold">See all</Text>
            <ChevronRightIcon size={18} color="#4ADE80" />
          </TouchableOpacity>
        </View>

        {/* Transaction List */}
        <View className="gap-3 pb-32">
          {transactions.map((tx) => (
            <TouchableOpacity
              key={tx.id}
              className="flex-row items-center justify-between p-4 rounded-[24px] bg-[#ffffff6d] dark:bg-[#0000005e]"
            >
              <View className="flex-row items-center gap-3">
                {isDark ? (
                  <Image
                    source={tx.type === 'send' ? require('@/assets/icons/arrow-up-fill-dark.png') : require('@/assets/icons/arrow-down-fill-dark.png')}
                    className="w-8 h-8"
                    resizeMode="contain"
                  />
                ) : (
                  <Image
                    source={tx.type === 'send' ? require('@/assets/icons/arrow-up-fill.png') : require('@/assets/icons/arrow-down-fill.png')}
                    className="w-8 h-8"
                    resizeMode="contain"
                  />
                )}
                <View>
                  <Text className="text-base font-semibold">
                    {tx.type === 'send' ? 'Transfer to ' : 'Deposit from '}
                    {tx.target}
                  </Text>
                  <Text className="text-sm opacity-40 font-medium">{tx.date}</Text>
                </View>
              </View>
              <View className="items-end">
                <Text className="text-base font-semibold">{tx.amount}</Text>
                <Text className={cn(
                  "text-[12px] font-semibold mt-0.5",
                  tx.status === 'Pending' ? "text-[#ffd149]" : "text-[#21fe72]"
                )}>{tx.status}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

export default Wallet
