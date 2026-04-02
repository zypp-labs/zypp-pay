import { View, Image, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native'
import React, { useState } from 'react'
import { SafeAreaView, useColorScheme, Text, EyeIcon, EyeOffIcon, UploadIcon } from '@/components/ui'
import { router } from 'expo-router'
import { cn } from '@/components/ui/utils/cn'
import PinInput from '@/components/ui/pin-input'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'

const CreateAccount = () => {
    const [currentStep, setCurrentStep] = useState(1);
    const [username, setUsername] = useState("");
    const [pin, setPin] = useState("");
    const [pinConfirm, setPinConfirm] = useState("");
    const [showPin, setShowPin] = useState(false);
    const [showConfirmPin, setShowConfirmPin] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const totalSteps = 4;
    const theme = useColorScheme()

    const isContinueDisabled = currentStep === 2 && pin.length < 4;

    const handleContinue = () => {
        if (currentStep < totalSteps) {
            setCurrentStep(prev => prev + 1);
        } else {
            setIsLoading(true);
            setTimeout(() => {
                router.push("/send");
            }, 3000);
        }
    };

    return (
        <SafeAreaView className={cn('relative px-6 bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1')}>
            <View className='absolute left-0 right-0 top-0 bottom-0'>
                {theme === "light" ? <Image source={require('@/assets/images/bottom-gradient.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" /> :
                    <Image source={require('@/assets/images/bottom-gradient-dark.png')} className='absolute bottom-0 w-full h-full' resizeMode="cover" />
                }
            </View>

            {isLoading ? (
                <Animated.View
                    entering={FadeIn.duration(600)}
                    className="flex-1 w-full items-center justify-center"
                >
                    <ActivityIndicator size="small" color={theme === 'light' ? '#000000' : '#fff'} />
                </Animated.View>
            ) : (
                <Animated.View
                    exiting={FadeOut.duration(400)}
                    className="flex-1 w-full"
                >
                    <View className='flex flex-row items-center w-full justify-between mt-6'>
                        {[...Array(totalSteps)].map((_, index) => {
                            const stepNumber = index + 1;
                            const canGoBack = stepNumber < currentStep;

                            return (
                                <TouchableOpacity
                                    key={index}
                                    activeOpacity={canGoBack ? 0.7 : 1}
                                    onPress={() => {
                                        if (canGoBack) {
                                            setCurrentStep(stepNumber);
                                        }
                                    }}
                                    className={cn(
                                        'h-2 w-[82px] rounded-full',
                                        index < currentStep ? 'bg-black dark:bg-white' : 'bg-black/20 dark:bg-white/20'
                                    )}
                                />
                            );
                        })}
                    </View>
                    {currentStep === 1 && (
                        <View className="flex-1">
                            <View className='flex flex-col items-start justify-center gap-2 mt-10'>
                                <Text className='text-3xl font-semibold tracking-[-0.9]'>Create a username</Text>
                                <Text className='text-lg font-semibold tracking-[-0.5] leading-tight opacity-60'>Usernames are used for the Zypp ID, for swift identification and verification</Text>
                            </View>
                            <View className="mt-10 flex flex-row items-center bg-[#D5D5D530] dark:bg-[#21212130] h-[51px] rounded-[18px] px-6 border border-[#00000013] dark:border-[#FFFFFF13]">
                                <TextInput
                                    value={username}
                                    onChangeText={setUsername}
                                    placeholder=""
                                    placeholderTextColor={theme === "light" ? "#A3A3A3" : "#636366"}
                                    className="flex-1 text-lg font-medium lowercase text-black dark:text-white"
                                    autoFocus
                                />
                                <View className="flex flex-row items-center gap-2">
                                    <Text className="text-lg font-medium text-black/90 dark:text-white/40">.zypp</Text>
                                    <Image source={require('@/assets/icons/verified-rounded.png')} width={8} height={8} className='h-5 w-5' />
                                </View>
                            </View>
                        </View>
                    )}
                    {currentStep === 2 && (
                        <View className="flex-1">
                            <View className='flex flex-col items-start justify-center gap-2 mt-10 mb-10'>
                                <Text className='text-3xl font-semibold tracking-[-0.9]'>Secure your wallet</Text>
                                <Text className='text-lg font-semibold tracking-[-0.5] leading-tight opacity-60'>Set a pin or use your biometrics to secure your wallet. Zypp Labs doesn’t know your pin.</Text>
                            </View>
                            <PinInput
                                length={4}
                                value={pin}
                                onChange={(v) => setPin(v)}
                                autoFocus
                                secure={!showPin}
                            />
                            <TouchableOpacity
                                onPress={() => setShowPin(!showPin)}
                                className="mt-6 flex flex-row items-center gap-2"
                            >
                                {showPin ? (
                                    <EyeOffIcon size={20} color="white" className="text-black/40 dark:text-white/40" />
                                ) : (
                                    <EyeIcon size={20} color="white" className="text-black/40 dark:text-white/40" />
                                )}
                                <Text className="text-base font-medium text-black dark:text-white">
                                    {showPin ? "Hide PIN" : "Show PIN"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    )}
                    {currentStep === 3 && (
                        <View className="flex-1">
                            <View className='flex flex-col items-start justify-center gap-2 mt-10 mb-8'>
                                <Text className='text-3xl font-semibold tracking-[-0.9]'>Backup your account</Text>
                                <Text className='text-lg font-semibold tracking-[-0.5] leading-tight opacity-60'>Connect your Google account so you can recover your Zypp account on any device.</Text>
                            </View>

                            <View className="w-full gap-3">
                                <TouchableOpacity
                                    className="flex flex-row items-center justify-center h-14 rounded-[18px] bg-black dark:bg-white gap-3"
                                >
                                    <Image source={require('@/assets/icons/google.png')} className="w-6 h-6" />
                                    <Text className="text-lg font-semibold text-white dark:text-black">Connect Google Account</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    onPress={() => setCurrentStep(4)}
                                    className="flex flex-row items-center justify-center h-14 rounded-[18px] bg-[#92929230] dark:bg-[#D5D5D530] border border-[#00000013] dark:border-[#FFFFFF13]"
                                >
                                    <Text className="text-lg font-semibold text-black dark:text-white">I’ll do it later</Text>
                                </TouchableOpacity>
                            </View>

                            <View className="absolute bottom-28 left-0 right-0">
                                <View className="flex flex-row items-start bg-[#00D05315] dark:bg-[#00D05310] p-4 rounded-2xl border border-[#00D05320] gap-3">
                                    <Image source={require('@/assets/icons/info.png')} className="w-5 h-5 mt-0.5" />
                                    <Text className="flex-1 text-sm tracking-tight font-semibold text-white/80 leading-5">
                                        For security purposes, your Zypp Pay Account can only be logged in on one device at a time.
                                    </Text>
                                </View>
                            </View>
                        </View>
                    )}
                    {currentStep === 4 && (
                        <View className="flex-1">
                            <View className='flex flex-col items-start justify-center gap-2 mt-10 mb-8'>
                                <Text className='text-3xl font-semibold tracking-[-0.9]'>Add a profile picture</Text>
                                <Text className='text-lg font-semibold tracking-[-0.5] leading-tight opacity-60'>Add a profile picture to your account so your friends can identify you faster.</Text>
                            </View>

                            <TouchableOpacity
                                className="flex flex-row items-center justify-center h-14 w-full rounded-[18px] bg-black dark:bg-white gap-2 mb-6"
                            >
                                <Text className="text-lg font-semibold text-white dark:text-black">Upload picture</Text>
                                <UploadIcon size={19} strokeWidth={2} color={theme === "light" ? "white" : "black"} />
                            </TouchableOpacity>

                            <View className="w-full aspect-[4/3] rounded-[18px] bg-[#92929230] dark:bg-[#D5D5D510] border border-[#00000013] dark:border-[#FFFFFF13]" />
                        </View>
                    )}
                    <View className='absolute bottom-0 left-0 right-0 gap-3 pb-6'>
                        {currentStep === 2 && (
                            <TouchableOpacity
                                className="flex flex-row items-center justify-center h-14 rounded-[18px] bg-[#CBFFBC] gap-2"
                            >
                                <Text className="text-lg font-semibold text-black">Use Biometrics</Text>
                                <Image source={require('@/assets/icons/biometrics.png')} className="w-6 h-6" />
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            disabled={isContinueDisabled}
                            className={cn(
                                'flex flex-row rounded-[18px] h-14 items-center justify-center',
                                currentStep === 2
                                    ? (isContinueDisabled ? 'bg-black/40 border border-white/5' : 'bg-black border border-white/10')
                                    : (theme === 'light'
                                        ? (isContinueDisabled ? 'bg-[#CBFFBC]/40' : 'bg-[#CBFFBC]')
                                        : (isContinueDisabled ? 'bg-black/40 border border-white/5' : 'bg-black border border-white/10')),
                            )}
                            onPress={handleContinue}
                        >
                            <Text className={cn(
                                'text-lg font-semibold tracking-tight',
                                currentStep === 2
                                    ? (isContinueDisabled ? 'text-white/30' : 'text-white')
                                    : (theme === 'light'
                                        ? (isContinueDisabled ? 'text-black/30' : 'text-black')
                                        : (isContinueDisabled ? 'text-white/30' : 'text-white'))
                            )}>Continue</Text>
                        </TouchableOpacity>
                    </View>
                </Animated.View>
            )}
        </SafeAreaView>
    )
}

export default CreateAccount