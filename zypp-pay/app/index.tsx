import { View, Image, TouchableOpacity } from 'react-native'
import React from 'react'
import { SafeAreaView, Text, useColorScheme } from '@/components/ui'
import { router } from 'expo-router'

const Index = () => {
    const theme = useColorScheme()
    return (
        <SafeAreaView className='relative px-6 bg-[#F8F8F8] dark:bg-[#0A0A0A]'>
            <View className='absolute'>
                {theme === "light" ? <Image source={require('@/assets/images/bottom-gradient.png')} width={100} height={100} className='bottom-10' /> :
                    <Image source={require('@/assets/images/bottom-gradient-dark.png')} width={100} height={100} className='bottom-10' />
                }
            </View>

            <TouchableOpacity className='absolute bottom-10 left-6 right-6 gap-1.5 flex gap- flex-row bg-[#CBFFBC] dark:bg-black rounded-[18px] h-14 items-center justify-center' onPress={() => router.push("/create-account")}>
                <Text className='text-lg text-black dark:text-white font-medium tracking-tight'>Get Started</Text>
                {theme === "light" ? <Image source={require('@/assets/icons/arrow-up-right-rounded.png')} width={4} height={4} className='h-8 w-8' /> :
                    <Image source={require('@/assets/icons/arrow-up-right-rounded-dark.png')} width={4} height={4} className='h-8 w-8' />
                }
            </TouchableOpacity>
        </SafeAreaView>
    )
}

export default Index