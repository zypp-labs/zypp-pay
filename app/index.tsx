import { View, Image, TouchableOpacity, ActivityIndicator } from 'react-native'
import React, { useEffect } from 'react'
import { SafeAreaView, Text, useColorScheme } from '@/components/ui'
import { router } from 'expo-router'
import { useUserStore } from '@/store/useUserStore'

const Index = () => {
    const theme = useColorScheme()
    const { user, localState, initialize, hasInitialized, isLoading } = useUserStore()

    useEffect(() => {
        initialize();
    }, []);

    useEffect(() => {
        // Only route if we've finished initializing
        if (hasInitialized) {
            console.log(`[Index] Auth Check: user=${user ? user.username : 'null'}, isAuth=${localState?.isAuth}`);

            if (localState?.isAuth && user) {
                console.log('[Index] Authenticated and profile found, redirecting to send');
                router.replace('/(tabs)/send');
            } else {
                console.log('[Index] Not authenticated or profile missing, redirecting to welcome');
                router.replace('/(auth)/welcome');
            }
        } else {
            console.log(`[Index] Waiting for state to load... hasInitialized=${hasInitialized}, isLoading=${isLoading}`);
        }
    }, [hasInitialized, user, localState]);

    return (
        <SafeAreaView className='flex-1 items-center justify-center bg-[#F8F8F8] dark:bg-[#0A0A0A]'>
            <ActivityIndicator size="small" color="#CBFFBC" />
        </SafeAreaView>
    );
}

export default Index