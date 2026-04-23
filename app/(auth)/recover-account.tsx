import { cn, SafeAreaView, Text, useColorScheme } from '@/components/ui'
import PinInput from '@/components/ui/pin-input'
import { recoverAccount } from '@/backend/user'
import { useGoogleBackup } from '@/hooks/useGoogleBackup'
import { useUserStore } from '@/store/useUserStore'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import React, { useState } from 'react'
import { ActivityIndicator, Alert, Image, TouchableOpacity, View } from 'react-native'
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated'
import { IconSymbol } from '@/components/ui/IconSymbol'

WebBrowser.maybeCompleteAuthSession();

const RecoverAccount = () => {
    const theme = useColorScheme()
    const [pin, setPin] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const { setUser } = useUserStore()
    const { ready, restore } = useGoogleBackup()

    const handleRecover = async () => {
        if (pin.length < 4) return
        setIsLoading(true)
        try {
            // restore() will prompt Google sign-in, fetch + decrypt the backup
            // We pass an empty string for expectedPublicKey — recoverAccount will validate via Supabase
            const secretKeyBytes = await restore(pin)
            const user = await recoverAccount(secretKeyBytes, pin)
            setUser(user)
            router.replace('/(tabs)/wallet')
        } catch (err) {
            Alert.alert('Recovery failed', (err as Error).message)
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <SafeAreaView className={cn('relative px-6 bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1')}>
            <View className='absolute left-0 right-0 top-0 bottom-0'>
                {theme === "light" ? <Image source={require('@/assets/images/bottom-gradient.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" /> :
                    <Image source={require('@/assets/images/bottom-gradient-dark.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" />
                }
            </View>
            <TouchableOpacity className=' flex items-center mt-4 justify-center size-14 rounded-full' onPress={() => router.back()}>
                <IconSymbol name="chevron.backward" color="white" weight="medium" size={17} />
            </TouchableOpacity>
            <View className='flex-1 justify-end gap-5'>

                <Animated.View
                    entering={FadeInDown.delay(500).duration(1000).springify()}
                    className="gap-2"
                >
                    <Text className="text-3xl font-semibold tracking-[-0.9] text-black dark:text-white">
                        Recover your wallet
                    </Text>
                    <Text className="text-md font-medium tracking-[-0.3] leading-tight opacity-60 text-black dark:text-white">
                        Enter your most recent pin and use your google account to retreiev your info.
                    </Text>
                </Animated.View>



                <PinInput length={4} value={pin} onChange={setPin} secure autoFocus />
                <Animated.View
                    entering={FadeInUp.delay(800).duration(1000).springify()}
                    className='gap-3'
                >
                    {isLoading ? (
                        <ActivityIndicator size='small' color={theme === 'light' ? '#000' : '#fff'} />
                    ) : (
                        <TouchableOpacity
                            className='h-14 rounded-[18px] bg-black dark:bg-white flex-row items-center justify-center gap-3'
                            onPress={handleRecover}
                            disabled={!ready || pin.length < 4}
                            style={{ opacity: !ready || pin.length < 4 ? 0.5 : 1 }}
                        >
                            <Image source={require('@/assets/icons/google.png')} className='w-6 h-6' />
                            <Text className='text-lg font-semibold text-white dark:text-black'>Recover with Google</Text>
                        </TouchableOpacity>
                    )}
                </Animated.View>
            </View>

        </SafeAreaView>
    )
}

export default RecoverAccount
