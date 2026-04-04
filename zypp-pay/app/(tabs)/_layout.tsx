import React from 'react';
import { Tabs } from 'expo-router';
import { View, Image, Text, Platform } from 'react-native';
import { useColorScheme } from '@/hooks/useColorScheme';
import { cn } from '@/components/ui/utils/cn';

import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

export default function TabLayout() {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const bgColor = isDark ? "#0A0A0A" : "#F8F8F8";

    return (
        <View className="flex-1">
            <Tabs
                screenOptions={{
                    headerShown: false,
                    tabBarStyle: {
                        position: 'absolute',
                        marginBottom: 24,
                        marginLeft: 42,
                        marginRight: 42,
                        height: 78,
                        borderRadius: 48,
                        backgroundColor: isDark ? '#00000099' : 'rgb(255, 255, 255, 0.7)',
                        borderTopWidth: 0,
                        elevation: 0,
                        paddingInline: 10,
                        paddingBottom: 0,
                        borderWidth: 1,
                        borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)',
                        zIndex: 100,
                    },
                    tabBarItemStyle: {
                        height: 72,
                        justifyContent: 'center',
                        alignItems: 'center',
                        paddingTop: 18,
                        paddingBottom: 0,
                    },
                    tabBarShowLabel: false,
                    tabBarBackground: () => (
                        <BlurView
                            intensity={isDark ? 80 : 100}
                            tint={isDark ? "dark" : "light"}
                            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 36, overflow: 'hidden' }}
                        />
                    ),
                }}
            >
                <Tabs.Screen
                    name="send"
                    options={{
                        title: 'Pay',
                        tabBarIcon: ({ focused }) => (
                            <View className="items-center justify-center">
                                <Image
                                    source={isDark ? require('@/assets/icons/pay-dark.png') : require('@/assets/icons/pay-light.png')}
                                    style={{ width: 22, height: 22, opacity: focused ? 1 : 0.4 }}
                                />
                                <Text
                                    numberOfLines={1}
                                    className={cn(
                                        "text-[11px] font-medium mt-1",
                                        focused ? (isDark ? "text-white" : "text-black") : (isDark ? "text-white/40" : "text-black/40")
                                    )}
                                >Pay</Text>
                            </View>
                        ),
                    }}
                />
                <Tabs.Screen
                    name="receive"
                    options={{
                        title: 'Receive',
                        tabBarIcon: ({ focused }) => (
                            <View className="items-center justify-center">
                                <Image
                                    source={isDark ? require('@/assets/icons/receive-dark.png') : require('@/assets/icons/receive-light.png')}
                                    style={{ width: 22, height: 22, opacity: focused ? 1 : 0.4 }}
                                // classNam
                                />
                                <Text
                                    numberOfLines={1}
                                    className={cn(
                                        "text-[11px] font-medium mt-1 w-full",
                                        focused ? (isDark ? "text-white" : "text-black") : (isDark ? "text-white/40" : "text-black/40")
                                    )}
                                >Receive</Text>
                            </View>
                        ),
                    }}
                />
                <Tabs.Screen
                    name="wallet"
                    options={{
                        title: 'Wallet',
                        tabBarIcon: ({ focused }) => (
                            <View className="items-center justify-center">
                                <Image
                                    source={isDark ? require('@/assets/icons/wallet-dark.png') : require('@/assets/icons/wallet-light.png')}
                                    style={{ width: 22, height: 22, opacity: focused ? 1 : 0.4 }}
                                />
                                <Text
                                    numberOfLines={1}
                                    className={cn(
                                        "text-[11px] font-medium mt-1 w-full",
                                        focused ? (isDark ? "text-white" : "text-black") : (isDark ? "text-white/40" : "text-black/40")
                                    )}
                                >Wallet</Text>
                            </View>
                        ),
                    }}
                />
            </Tabs>
            <LinearGradient
                pointerEvents="none"
                colors={['transparent', bgColor]}
                style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 160, zIndex: 10 }}
            />
        </View>
    );
}
