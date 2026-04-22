import { View, Image, TouchableOpacity } from 'react-native'
import React from 'react'
import { SafeAreaView, Text, useColorScheme } from '@/components/ui'
import { router } from 'expo-router'
import Animated, { FadeIn, FadeInDown, FadeInUp } from 'react-native-reanimated'
import { cn } from '@/components/ui/utils/cn'

const Welcome = () => {
    const theme = useColorScheme()
    const isDark = theme === 'dark'

    return (
        <SafeAreaView className='relative px-6 bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1'>
            {/* Top Gradient Background */}
            <View className='absolute left-0 right-0 top-[-10rem] bottom-0 rotate-180'>
                {isDark ?
                    <Image source={require('@/assets/images/bottom-gradient-dark.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" /> :
                    <Image source={require('@/assets/images/bottom-gradient.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" />
                }
            </View>

            {/* Background "Z" Logo */}
            <Animated.View
                entering={FadeIn.delay(300).duration(1500)}
                className="absolute top-[5%] left-[-10%] right-[-50%] dark:right-[-40%] bottom-0 items-center justify-center opacity-[0.1] dark:opacity-[0.3]"
                pointerEvents="none"
            >
                <Image
                    source={isDark ? require('@/assets/images/zypp-big-dark.png') : require('@/assets/images/zypp-big-light.png')}
                    style={{ width: '70%', height: '50%' }}
                    resizeMode="contain"
                />
            </Animated.View>

            <View className="flex-1 justify-between py-6">
                <View className="flex-1 justify-end pb-8">
                    <Animated.View
                        entering={FadeInDown.delay(500).duration(1000).springify()}
                        className="gap-2"
                    >
                        <Text className="text-3xl font-semibold tracking-[-0.9] text-black dark:text-white">
                            Pay without the internet!
                        </Text>
                        <Text className="text-sm font-medium tracking-[-0.3] leading-tight opacity-60 text-black dark:text-white">
                            Zypp Pay is the world&apos;s first universal QR-code offline payment system, and is built on Solana.
                        </Text>
                    </Animated.View>
                </View>

                <Animated.View
                    entering={FadeInUp.delay(800).duration(1000).springify()}
                    className='gap-3'
                >
                    <TouchableOpacity
                        activeOpacity={0.9}
                        className={cn(
                            'flex flex-row gap-1 bg-black dark:bg-white rounded-[18px] h-14 items-center justify-center shadow-2xl',
                        )}
                        onPress={() => router.push("/(auth)/create-account")}
                    >
                        <Text className='text-lg text-white dark:text-black font-semibold tracking-tight'>Get Started</Text>
                        <Image
                            source={require('@/assets/icons/arrow-up-right-rounded.png')}
                            style={{ width: 26, height: 26, tintColor: isDark ? 'black' : 'white' }}
                        />
                    </TouchableOpacity>
                    <TouchableOpacity
                        activeOpacity={0.7}
                        className='h-12 items-center justify-center'
                        onPress={() => router.push("/(auth)/recover-account")}
                    >
                        <Text className='text-base font-medium opacity-50 text-black dark:text-white'>Recover existing wallet</Text>
                    </TouchableOpacity>
                </Animated.View>
            </View>
        </SafeAreaView>
    )
}

export default Welcome
