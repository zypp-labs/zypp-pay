import { SafeAreaView, Text, useColorScheme } from '@/components/ui'
import PinInput from '@/components/ui/pin-input'
import { recoverAccount } from '@/backend/user'
import { useGoogleBackup } from '@/hooks/useGoogleBackup'
import { useUserStore } from '@/store/useUserStore'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import React, { useState } from 'react'
import { ActivityIndicator, Alert, Image, TouchableOpacity, View } from 'react-native'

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
        <SafeAreaView className='flex-1 px-6 bg-[#F8F8F8] dark:bg-[#0A0A0A]'>
            <View className='flex-1 justify-center gap-8'>
                <View className='gap-2'>
                    <Text className='text-3xl font-semibold tracking-[-0.9]'>Recover your wallet</Text>
                    <Text className='text-sm font-medium tracking-[-0.5] leading-tight opacity-60'>
                        Enter your PIN and connect your Google account to restore access.
                    </Text>
                </View>

                <PinInput length={4} value={pin} onChange={setPin} secure autoFocus />
            </View>

            <View className='absolute bottom-10 left-6 right-6 gap-3'>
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
            </View>
        </SafeAreaView>
    )
}

export default RecoverAccount
