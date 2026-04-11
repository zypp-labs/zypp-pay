import { SafeAreaView } from 'react-native-safe-area-context'
import { View, Image, TouchableOpacity, ScrollView, Alert, ActivityIndicator, RefreshControl, Modal } from 'react-native'
import React, { useState, useCallback, useEffect } from 'react'
import { cn, useColorScheme, Text } from '@/components/ui';
import { ChevronRightIcon, LogOutIcon, RefreshCwIcon, WalletIcon } from 'lucide-react-native';
import { useUserStore } from '@/store/useUserStore';
import { router, useFocusEffect } from 'expo-router';
import Animated, { FadeInDown, FadeInRight, ZoomIn, FadeIn, FadeInUp } from 'react-native-reanimated';
import { getLocalTransactions } from '@/backend/transaction';
import { Transaction, TransactionStatus } from '@/types/transaction';

const Wallet = () => {
  const theme = useColorScheme();
  const isDark = theme === 'dark';
  const { user, logout, refreshUser, initializeUSDC, isLoading: storeLoading } = useUserStore();
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [localTransactions, setLocalTransactions] = useState<Transaction[]>([]);

  const fetchTransactions = useCallback(async () => {
    const txs = await getLocalTransactions(10);
    setLocalTransactions(txs);
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchTransactions();
    }, [fetchTransactions])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshUser(), fetchTransactions()]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshUser, fetchTransactions]);

  const handleSetupUSDC = async () => {
    setIsLoading(true);
    try {
      const result = await initializeUSDC();
      if (result.status === 'queued') {
        setShowSetupModal(false);
        Alert.alert("Offline", "You are currently offline. The USDC account setup will be processed automatically when you're back online.");
      } else {
        setShowSetupModal(false);
        Alert.alert("Success", "USDC account initialized on-chain!");
      }
    } catch (error) {
      // Don't close the modal on error, just show the alert
      Alert.alert("Error", (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      "Logout",
      "Are you sure you want to logout?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Logout",
          style: "destructive",
          onPress: async () => {
            setIsLoading(true);
            try {
              await logout();
              router.replace('/');
            } finally {
              setIsLoading(false);
            }
          }
        }
      ]
    );
  };

  // Transaction List
  const transactionsToDisplay = localTransactions;

  const formatDate = (ts: number) => {
    return new Date(ts).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).replace(',', ' at');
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
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={isDark ? "#CBFFBC" : "#000"}
            colors={["#CBFFBC"]}
          />
        }
      >
        {/* Header */}
        <Animated.View
          entering={FadeInDown.duration(600).springify()}
          className="flex-row items-center justify-between mt-4"
        >
          <View className="flex-row items-center gap-1">
            <Text className="text-xl font-bold tracking-tight">{user?.zyppId || 'guest.zypp'}</Text>
            {isDark ? <Image source={require('@/assets/icons/edit-dark.png')} className="w-5 h-5" /> : <Image source={require('@/assets/icons/edit-light.png')} className="w-5 h-5" />}
          </View>
          <View className="flex-row items-center gap-4">
            <TouchableOpacity onPress={handleLogout} disabled={isLoading}>
              {isLoading ? (
                <ActivityIndicator size={20} color={isDark ? "white" : "black"} />
              ) : (
                <LogOutIcon size={20} strokeWidth={2} color={isDark ? "white" : "black"} opacity={0.8} />
              )}
            </TouchableOpacity>
            <Animated.View
              entering={ZoomIn.delay(200).duration(600)}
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
                <Text style={{ fontFamily: 'avatar' }} className="text-[#204A14] font-avatar text-xl mt-1">
                  {user?.username ? `${user.username.substring(0, 1)}.z` : '?.?'}
                </Text>
              </View>
            </Animated.View>
          </View>
        </Animated.View>

        {/* Title */}
        <Animated.View
          entering={FadeInDown.delay(200).duration(600).springify()}
          className="items-center mt-8"
        >
          <Text className="text-lg font-semibold opacity-60">Wallet</Text>
        </Animated.View>

        {/* Balance */}
        <Animated.View
          entering={ZoomIn.delay(400).duration(800).springify()}
          className="items-center mt-10"
        >
          <Text className="text-lg font-medium opacity-40">Total balance</Text>
          <View className="flex-row items-baseline mt-1">
            <Text className="text-[56px] font-medium tracking-tighter">${user?.usdcBalance.toFixed(2) || '0.00'}</Text>
            <Text className="text-xl font-semibold opacity-40 ml-2">USDC</Text>
          </View>

          <Animated.View
            entering={FadeInDown.delay(500).duration(600).springify()}
            className="flex-row items-center mt-2 bg-black/5 dark:bg-white/5 px-4 py-1.5 rounded-full"
          >
            <Text className="text-sm font-semibold opacity-50">{user?.confirmedBalance.toFixed(4) || '0.0000'} SOL</Text>
          </Animated.View>



          {/* Action Buttons */}
          <View className="flex-row gap-4 mt-12">
            <Animated.View entering={FadeInRight.delay(600).duration(600).springify()} className="flex-1">
              <TouchableOpacity
                className="flex-1 flex-row items-center justify-center h-14 rounded-3xl bg-[#7CBB6B] dark:bg-[#253222] gap-2"
                onPress={() => router.push('/(tabs)/send')}
              >
                <Image source={require('@/assets/icons/pay-dark.png')} className="w-5 h-5 dark:tint-[#6BC054]" style={theme === "dark" ? { tintColor: '#6BC054' } : { tintColor: '#000' }} />
                <Text className="text-lg font-semibold text-black dark:text-[#6BC054]">Send</Text>
              </TouchableOpacity>
            </Animated.View>
            <Animated.View entering={FadeInRight.delay(700).duration(600).springify()} className="flex-1">
              <TouchableOpacity
                className="flex-1 flex-row items-center justify-center h-14 rounded-3xl bg-[#7CBB6B] dark:bg-[#253222] gap-2"
                onPress={() => router.push('/(tabs)/receive')}
              >
                <Image source={require('@/assets/icons/receive-dark.png')} className="w-5 h-5 dark:tint-[#6BC054]" style={theme === "dark" ? { tintColor: '#6BC054' } : { tintColor: '#000' }} />
                <Text className="text-lg font-semibold text-black dark:text-[#6BC054]">Receive</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
          {/* Setup USDC Button (if not initialized) */}
          {!user?.usdcInitialized && (
            <Animated.View entering={FadeInDown.delay(600).springify()} className="mt-3 w-full">
              <TouchableOpacity
                onPress={() => setShowSetupModal(true)}
                disabled={isLoading}
                className="h-14 rounded-3xl bg-[#CBFFBC] flex-row items-center justify-center gap-2"
              >
                <Image source={require('@/assets/icons/verified-rounded.png')} className="w-5 h-5 tint-[#4ADE80]" style={{ tintColor: '#000' }} />
                <Text className="text-lg font-semibold text-black">Setup USDC Account</Text>
              </TouchableOpacity>
              <Text className="text-sm font-medium text-center mt-2 opacity-30 px-10">
                Requires a small SOL fee for on-chain rent.
              </Text>
            </Animated.View>
          )}
        </Animated.View>

        {/* Transaction History Header */}
        <Animated.View
          entering={FadeInDown.delay(800).duration(600).springify()}
          className="flex-row items-center justify-between mt-10 mb-6"
        >
          <Text className="text-xl font-semibold">Transaction History</Text>
          <TouchableOpacity className="flex-row items-center gap-1">
            <Text className="text-[#4ADE80] font-semibold">See all</Text>
            <ChevronRightIcon size={18} color="#4ADE80" />
          </TouchableOpacity>
        </Animated.View>

        {/* Transaction List */}
        <View className="gap-3 pb-32">
          {transactionsToDisplay.length > 0 ? (
            transactionsToDisplay.map((tx: any, index: number) => (
              <Animated.View
                key={tx.id}
                entering={FadeInDown.delay(900 + index * 100).duration(600).springify()}
              >
                <TouchableOpacity
                  className="flex-row items-center justify-between p-4 rounded-[24px] bg-[#ffffff6d] dark:bg-[#0000005e]"
                >
                  <View className="flex-row items-center gap-3">
                    {isDark ? (
                      <Image
                        source={tx.direction === 'sent' ? require('@/assets/icons/arrow-up-fill-dark.png') : require('@/assets/icons/arrow-down-fill-dark.png')}
                        className="w-8 h-8"
                        resizeMode="contain"
                      />
                    ) : (
                      <Image
                        source={tx.direction === 'sent' ? require('@/assets/icons/arrow-up-fill.png') : require('@/assets/icons/arrow-down-fill.png')}
                        className="w-8 h-8"
                        resizeMode="contain"
                      />
                    )}
                    <View>
                      <Text className="text-base font-semibold">
                        {tx.direction === 'sent' ? 'Transfer to ' : 'Deposit from '}
                        {tx.direction === 'sent' ? tx.receiver : (tx.sender || 'Unknown')}
                      </Text>
                      <Text className="text-sm opacity-40 font-medium">{formatDate(tx.timestamp)}</Text>
                    </View>
                  </View>
                  <View className="items-end">
                    <Text className="text-base font-semibold">
                      {tx.direction === 'sent' ? '-' : '+'}${tx.amount.toFixed(2)}
                    </Text>
                    <Text className={cn(
                      "text-[12px] font-semibold mt-0.5 uppercase",
                      tx.status === TransactionStatus.CONFIRMED ? "text-[#21fe72]" : "text-[#ffd149]"
                    )}>{tx.status}</Text>
                  </View>
                </TouchableOpacity>
              </Animated.View>
            ))
          ) : (
            <Animated.View
              entering={FadeIn.delay(600).duration(800)}
              className="items-center justify-center py-12"
            >
              <Image
                src={require("@/assets/images/empty-2.png")}
                className='w-48 h-48'
              />
              <Text className="text-lg font-semibold opacity-30">Zypp a user some usdc</Text>
            </Animated.View>
          )}
        </View>
      </ScrollView>

      {/* Setup USDC Modal */}
      <Modal
        visible={showSetupModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowSetupModal(false)}
      >
        <View className="flex-1 justify-end bg-black/80">
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => !isLoading && setShowSetupModal(false)}
            className="flex-1"
          />
          <Animated.View
            entering={FadeInUp.duration(600).springify()}
            className={cn(
              "rounded-t-[40px] px-6 pt-2 pb-10",
              isDark ? "bg-[#0A0A0A]" : "bg-white"
            )}
          >
            {/* Handle */}
            <View className="items-center mb-8">
              <View className="w-12 h-1.5 rounded-full bg-gray-300 dark:bg-white/10" />
            </View>

            <View className="items-center mb-8">
              <Text className="text-2xl font-semibold text-center">Setup USDC Account</Text>
              <Text className="text-md font-medium opacity-60 text-center mt-2 px-4">
                Initialize your USDC stablecoin account on the Solana blockchain to start receiving payments.
              </Text>
            </View>

            {/* Account Details Card */}
            <View className={cn(
              "w-full rounded-[24px] p-6 mb-8",
              isDark ? "bg-[#1A1A1A]" : "bg-[#F5F5F5]"
            )}>
              <View className="flex-row justify-between items-center mb-4">
                <Text className="text-base font-medium opacity-40">Network</Text>
                <Text className="text-base font-semibold">{process.env.EXPO_PUBLIC_SOLANA_CLUSTER?.toLocaleUpperCase()}</Text>
              </View>
              <View className="flex-row justify-between items-center mb-4">
                <Text className="text-base font-medium opacity-40">Token</Text>
                <Text className="text-base font-semibold">USDC (Stablecoin)</Text>
              </View>
              <View className="flex-row justify-between items-center">
                <Text className="text-base font-medium opacity-40">Estimated Fee</Text>
                <Text className="text-base font-semibold text-[#7CBB6B]">~0.002 SOL</Text>
              </View>
            </View>

            {/* Action Button */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleSetupUSDC}
              disabled={isLoading || user?.confirmedBalance === 0}
              className={cn(
                "w-full h-16 rounded-[24px] items-center justify-center flex-row gap-3",
                (isLoading || user?.confirmedBalance === 0) ? "bg-[#CBFFBC]/40" : "bg-[#CBFFBC]"
              )}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#000" />
              ) : (
                <>
                  <Text className="text-xl font-semibold tracking-tight text-black">
                    {user?.confirmedBalance === 0 ? "Insufficient SOL" : "Initialize Now"}
                  </Text>
                  {user?.confirmedBalance !== 0 && (
                    <Image source={require('@/assets/icons/verified-rounded.png')} className="w-5 h-5 tint-[#4ADE80] saturate-0" style={{ tintColor: '#000' }} />
                  )}
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setShowSetupModal(false)}
              disabled={isLoading}
              className="mt-4 py-2 items-center"
            >
              <Text className="text-base font-semibold opacity-40">Maybe Later</Text>
            </TouchableOpacity>

            {/* Footer */}
            <View className="items-center mt-8">
              <View className="flex-row items-center gap-1">
                <Text className={cn(
                  "text-sm font-medium tracking-tighter",
                  isDark ? "text-white/40" : "text-black/40"
                )}>
                  Powered by
                </Text>
                <Image
                  source={isDark ? require('@/assets/images/zypplabs-dark.png') : require('@/assets/images/zypplabs-light.png')}
                  className="w-16 h-5 -mt-0.5"
                  resizeMode="contain"
                />
              </View>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

export default Wallet
