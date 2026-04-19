import { View, Image, TouchableOpacity, TextInput, ActivityIndicator, Alert, Switch } from 'react-native'
import React, { useState, useEffect } from 'react'
import { SafeAreaView, useColorScheme, Text, EyeIcon, EyeOffIcon, UploadIcon, Button } from '@/components/ui'
import { router } from 'expo-router'
import { cn } from '@/components/ui/utils/cn'
import PinInput from '@/components/ui/pin-input'
import Animated, { FadeIn, FadeOut, FadeInDown, FadeInUp, Layout, ZoomIn } from 'react-native-reanimated'
import { useUserStore } from '@/store/useUserStore'
import * as userBackend from '@/backend/user'
import * as ImagePicker from 'expo-image-picker'
import { CameraIcon, BellIcon } from 'lucide-react-native'
import { PermissionRequester } from '@/components/ui/permission-requester'

const CreateAccount = () => {
    const [currentStep, setCurrentStep] = useState(1);
    const [username, setUsername] = useState("");
    const [pin, setPin] = useState("");
    const [showPin, setShowPin] = useState(false);
    // const [imageUri, setImageUri] = useState<string | null>(null);
    const [isBiometricSupported, setIsBiometricSupported] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const { setUser, toggleBiometrics } = useUserStore();

    useEffect(() => {
        const checkBiometrics = async () => {
            const supported = await userBackend.isBiometricSupported();
            setIsBiometricSupported(supported);
        };
        checkBiometrics();
    }, []);

    const totalSteps = 4; // Increased to 4 to include Permissions step
    const theme = useColorScheme()

    const isContinueDisabled =
        (currentStep === 1 && username.trim().length === 0) ||
        (currentStep === 2 && pin.length < 4);

    /*
    const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.7,
        });

        if (!result.canceled) {
            setImageUri(result.assets[0].uri);
        }
    };
    */

    const handleContinue = async () => {
        console.log(`[Onboarding] Moving from step ${currentStep} to ${currentStep + 1}`);
        if (currentStep < totalSteps) {
            if (currentStep === 1) {
                console.log(`[Onboarding] Validating username: ${username}`);
                setIsLoading(true);
                const available = await userBackend.isUsernameAvailable(username);
                setIsLoading(false);
                if (!available) {
                    console.warn(`[Onboarding] Username taken: ${username}`);
                    Alert.alert("Username Taken", "This username is already taken. Please choose another one.");
                    return;
                }
                console.log(`[Onboarding] Username ${username} is available`);
            } else if (currentStep === 3) {
                // Actually create the account here, before the permissions screen
                // That way, when they finish permissions, they just go straight to the wallet
                console.log(`[Onboarding] Finalizing account creation for ${username}`);
                setIsLoading(true);
                try {
                    const newUser = await userBackend.createAccount(username, pin);
                    console.log(`[Onboarding] Account created successfully for ${username}`, newUser.id);
                    setUser(newUser);
                } catch (error) {
                    console.error(`[Onboarding] Account creation failed:`, error);
                    Alert.alert("Error", (error as Error).message);
                    setIsLoading(false);
                    return; // Don't advance to step 4
                } finally {
                    setIsLoading(false);
                }
            }
            setCurrentStep(prev => prev + 1);
        } else {
            // After Step 4 (Permissions)
            console.log(`[Onboarding] Onboarding complete, navigating to wallet`);
            router.replace("/(tabs)/wallet");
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
                    layout={Layout.springify()}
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
                                        'h-2 w-[110px] rounded-full',
                                        index < currentStep ? 'bg-black dark:bg-white' : 'bg-black/20 dark:bg-white/20'
                                    )}
                                />
                            );
                        })}
                    </View>

                    <Animated.View
                        key={currentStep}
                        entering={FadeInDown.duration(600).springify()}
                        className="flex-1"
                    >
                        {currentStep === 1 && (
                            <View className="flex-1">
                                <View className='flex flex-col items-start justify-center gap-2 mt-10'>
                                    <Text className='text-3xl font-semibold tracking-[-0.9]'>Create a username</Text>
                                    <Text className='text-lg font-medium tracking-[-0.5] leading-tight opacity-60'>Usernames are used for the Zypp ID, for swift identification and verification</Text>
                                </View>
                                <Animated.View
                                    entering={FadeInUp.delay(200).springify()}
                                    className="mt-10 flex flex-row items-center bg-[#D5D5D530] dark:bg-[#21212130] h-[51px] rounded-[18px] px-6 border border-[#00000013] dark:border-[#FFFFFF13]"
                                >
                                    <TextInput
                                        value={username}
                                        onChangeText={setUsername}
                                        placeholder=""
                                        placeholderTextColor={theme === "light" ? "#A3A3A3" : "#636366"}
                                        className="flex-1 text-lg font-medium lowercase text-black dark:text-white"
                                        autoFocus
                                        autoCorrect={false}
                                    />
                                    <View className="flex flex-row items-center gap-2">
                                        <Text className="text-lg font-medium text-black/90 dark:text-white/40">.zypp</Text>
                                        <Image source={require('@/assets/icons/verified-rounded.png')} width={8} height={8} className='h-5 w-5' />
                                    </View>
                                </Animated.View>
                            </View>
                        )}
                        {currentStep === 2 && (
                            <View className="flex-1">
                                <View className='flex flex-col items-start justify-center gap-2 mt-10 mb-10'>
                                    <Text className='text-3xl font-semibold tracking-[-0.9]'>Secure your wallet</Text>
                                    <Text className='text-lg font-medium tracking-[-0.5] leading-tight opacity-60'>Set a pin or use your biometrics to secure your wallet. Zypp Labs doesn’t know your pin.</Text>
                                </View>
                                <Animated.View entering={ZoomIn.delay(200).springify()}>
                                    <PinInput
                                        length={4}
                                        value={pin}
                                        onChange={(v) => setPin(v)}
                                        autoFocus
                                        secure={!showPin}
                                    />
                                </Animated.View>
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
                                    <Text className='text-lg font-medium tracking-[-0.5] leading-tight opacity-60'>Connect your Google account so you can recover your Zypp account on any device.</Text>
                                </View>

                                <View className="w-full gap-3">
                                    <Animated.View entering={FadeInUp.delay(200).springify()}>
                                        <TouchableOpacity
                                            className="h-14 rounded-[18px] flex items-center justify-center bg-black dark:bg-white flex-row gap-3"
                                            onPress={() => handleContinue()}
                                        >
                                            <Image source={require('@/assets/icons/google.png')} className="w-6 h-6" />
                                            <Text className="text-lg font-semibold text-white dark:text-black">Connect Google Account</Text>
                                        </TouchableOpacity>
                                    </Animated.View>

                                    <Animated.View entering={FadeInUp.delay(400).springify()}>
                                        <TouchableOpacity
                                            onPress={handleContinue}
                                            className="h-14 rounded-[18px] bg-[#92929230] dark:bg-[#d2d2d212] border-[#00000013] dark:border-[#FFFFFF13] items-center justify-center"
                                        >
                                            <Text className="text-lg font-semibold text-black dark:text-white">I’ll do it later</Text>
                                        </TouchableOpacity>
                                    </Animated.View>
                                </View>

                                <Animated.View
                                    entering={FadeInUp.delay(600).springify()}
                                    className="absolute bottom-28 left-0 right-0"
                                >
                                    <View className="flex flex-row items-start bg-[#00D05315] dark:bg-[#00D05310] p-4 rounded-2xl border border-[#00D05320] gap-3">
                                        <Image source={require('@/assets/icons/info.png')} className="w-5 h-5 mt-0.5" />
                                        <Text className="flex-1 text-sm tracking-tight font-semibold text-white/80 leading-5">
                                            For security purposes, your Zypp Pay Account can only be logged in on one device at a time.
                                        </Text>
                                    </View>
                                </Animated.View>
                            </View>
                        )}
                        {currentStep === 4 && (
                            <View className="flex-1">
                                <View className='flex flex-col items-start justify-center gap-2 mt-10 mb-8'>
                                    <Text className='text-3xl font-semibold tracking-[-0.9]'>Enable Permissions</Text>
                                    <Text className='text-lg font-medium tracking-[-0.5] leading-tight opacity-60'>Zypp needs these permissions to scan QR codes and keep you updated on your transactions.</Text>
                                </View>

                                <View className="w-full gap-4">
                                    <PermissionRequester permission="camera">
                                        {({ status, requestPermission }) => (
                                            <View className="flex-row items-center justify-between p-4 bg-black/5 dark:bg-white/5 rounded-2xl">
                                                <View className="flex-row items-center gap-3">
                                                    <View className="w-10 h-10 rounded-full bg-black/10 dark:bg-white/10 items-center justify-center">
                                                        <CameraIcon size={20} color={theme === 'light' ? 'black' : 'white'} />
                                                    </View>
                                                    <View>
                                                        <Text className="font-semibold text-lg">Camera</Text>
                                                        <Text className="opacity-60 text-sm">For scanning QR codes</Text>
                                                    </View>
                                                </View>
                                                <Switch
                                                    value={status === 'granted'}
                                                    onValueChange={requestPermission}
                                                    disabled={status === 'granted'}
                                                />
                                            </View>
                                        )}
                                    </PermissionRequester>

                                    <PermissionRequester permission="notifications">
                                        {({ status, requestPermission }) => (
                                            <View className="flex-row items-center justify-between p-4 bg-black/5 dark:bg-white/5 rounded-2xl">
                                                <View className="flex-row items-center gap-3">
                                                    <View className="w-10 h-10 rounded-full bg-black/10 dark:bg-white/10 items-center justify-center">
                                                        <BellIcon size={20} color={theme === 'light' ? 'black' : 'white'} />
                                                    </View>
                                                    <View>
                                                        <Text className="font-semibold text-lg">Notifications</Text>
                                                        <Text className="opacity-60 text-sm">For transaction alerts</Text>
                                                    </View>
                                                </View>
                                                <Switch
                                                    value={status === 'granted'}
                                                    onValueChange={requestPermission}
                                                    disabled={status === 'granted'}
                                                />
                                            </View>
                                        )}
                                    </PermissionRequester>
                                </View>

                                <Animated.View
                                    entering={FadeInUp.delay(600).springify()}
                                    className="absolute bottom-28 left-0 right-0"
                                >
                                    <TouchableOpacity
                                        onPress={handleContinue}
                                        className="h-14 rounded-[18px] bg-black dark:bg-white items-center justify-center"
                                    >
                                        <Text className="text-lg font-semibold text-white dark:text-black">Finish Setup</Text>
                                    </TouchableOpacity>
                                </Animated.View>
                            </View>
                        )}
                    </Animated.View>

                    <View className='absolute bottom-0 left-0 right-0 gap-3'>
                        {currentStep === 2 && isBiometricSupported && (
                            <Animated.View entering={FadeInUp.springify()}>
                                <TouchableOpacity
                                    className="h-14 rounded-[18px] bg-[#CBFFBC] flex-row items-center justify-center gap-2"
                                    onPress={async () => {
                                        const success = await userBackend.authenticateWithBiometrics();
                                        if (success) {
                                            await toggleBiometrics(true);
                                            Alert.alert("Success", "Biometrics enabled!");
                                        }
                                    }}
                                >
                                    <Text className="text-lg font-semibold text-black">Use Biometrics</Text>
                                    <Image source={require('@/assets/icons/biometrics.png')} className="w-6 h-6" />
                                </TouchableOpacity>
                            </Animated.View>
                        )}
                        {currentStep !== 3 && (
                            <Animated.View entering={FadeInUp.delay(100).springify()}>
                                <TouchableOpacity
                                    disabled={isContinueDisabled}
                                    className={cn(
                                        'h-14 rounded-[18px] border border-white/10 flex-row items-center justify-center',
                                        currentStep === 2
                                            ? 'bg-black'
                                            : (theme === 'light' ? 'bg-[#CBFFBC]' : 'bg-black'),
                                        isContinueDisabled && 'opacity-50'
                                    )}
                                    onPress={handleContinue}
                                >
                                    <Text className={cn(
                                        'text-lg font-semibold tracking-tight',
                                        currentStep === 2
                                            ? 'text-white'
                                            : (theme === 'light' ? 'text-black' : 'text-white')
                                    )}>
                                        {currentStep === totalSteps ? 'Finish' : 'Continue'}
                                    </Text>
                                </TouchableOpacity>
                            </Animated.View>
                        )}
                    </View>
                </Animated.View>
            )}
        </SafeAreaView>
    )
}

export default CreateAccount
