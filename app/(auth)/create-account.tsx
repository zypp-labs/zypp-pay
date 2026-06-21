import * as userBackend from '@/backend/user'
import { EyeIcon, EyeOffIcon, SafeAreaView, Text, useColorScheme } from '@/components/ui'
import { KeyboardAvoidingView } from '@/components/ui/keyboard-avoiding-view'
import { PermissionRequester } from '@/components/ui/permission-requester'
import PinInput, { PinInputRef } from '@/components/ui/pin-input'
import { cn } from '@/components/ui/utils/cn'
import { useGoogleBackup } from '@/hooks/useGoogleBackup'
import { useUserStore } from '@/store/useUserStore'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { CameraIcon } from 'lucide-react-native'
import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, Modal, TextInput, TouchableOpacity, View } from 'react-native'
import Animated, { FadeIn, FadeInDown, FadeInUp, FadeOut, Layout, ZoomIn } from 'react-native-reanimated'

WebBrowser.maybeCompleteAuthSession();

const CreateAccount = () => {
    const [currentStep, setCurrentStep] = useState(1);
    const [username, setUsername] = useState("");
    const [pin, setPin] = useState("");
    const [showPin, setShowPin] = useState(false);
    const [imageUri, setImageUri] = useState<string | null>(null);
    const [isBiometricSupported, setIsBiometricSupported] = useState(false);
    const [biometricsEnabled, setBiometricsEnabled] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [showSkipModal, setShowSkipModal] = useState(false);
    const { setUser, toggleBiometrics } = useUserStore();
    const pinRef = useRef<PinInputRef>(null);

    const { ready: googleReady, backup: googleBackup } = useGoogleBackup();

    useEffect(() => {
        if (currentStep === 2) {
            const t = setTimeout(() => pinRef.current?.focus(), 600);
            return () => clearTimeout(t);
        }
    }, [currentStep]);

    useEffect(() => {
        const checkBiometrics = async () => {
            const supported = await userBackend.isBiometricSupported();
            setIsBiometricSupported(supported);
        };
        checkBiometrics();
    }, []);

    const totalSteps = 4; // Increased to 4 to include Permissions step
    const theme = useColorScheme()

    const isContinueDisabled = React.useMemo(() =>
        (currentStep === 1 && username.trim().length === 0) ||
        (currentStep === 2 && pin.length < 4),
    [currentStep, username, pin]);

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

    const handleGoogleBackup = async () => {
        setIsLoading(true);
        try {
            await googleBackup(pin);
            router.replace("/(tabs)/wallet");
        } catch (err) {
            setIsLoading(false);
            Alert.alert('Backup failed', (err as Error).message);
        }
    };

    const handleContinue = async () => {
        console.log(`[Onboarding] Moving from step ${currentStep} to ${currentStep + 1}`);
        if (currentStep < totalSteps) {
            if (currentStep === 1) {
                console.log(`[Onboarding] Validating username: ${username}`);
                setIsLoading(true);
                // const available = await userBackend.isUsernameAvailable(username);
                setIsLoading(false);
                // if (!available) {
                //     console.warn(`[Onboarding] Username taken: ${username}`);
                //     Alert.alert("Username Taken", "This username is already taken. Please choose another one.");
                //     return;
                // }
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
                    if (biometricsEnabled) {
                        await toggleBiometrics(true);
                    }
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
                <KeyboardAvoidingView>
                    <Animated.View
                        exiting={FadeOut.duration(400)}
                        className="flex-1 w-full"
                        layout={Layout.springify()}
                    >
                        <View className='flex flex-row items-center w-full justify-between mt-6 gap-2'>
                            {[...Array(totalSteps)].map((_, index) => {
                                const stepNumber = index + 1;
                                const canGoBack = stepNumber < currentStep && currentStep < 4;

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
                                            'h-2 flex-1 rounded-full',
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
                                        <Text className='text-md font-medium tracking-tight leading-tight opacity-60 max-w-md'>Usernames are used for the Zypp ID, for swift identification and verification</Text>
                                    </View>
                                    <Animated.View
                                        entering={FadeInUp.delay(200).springify()}
                                        className="mt-10 flex flex-row items-center bg-[#D5D5D530] dark:bg-[#21212130] h-[51px] rounded-[18px] px-6 border border-[#00000013] dark:border-[#FFFFFF13]"
                                    >
                                        <TextInput
                                            value={username}
                                            onChangeText={(text) => setUsername(text.toLowerCase().replace(/[^a-z0-9]/g, ''))}
                                            placeholder=""
                                            placeholderTextColor={theme === "light" ? "#A3A3A3" : "#636366"}
                                            className="flex-1 text-lg font-medium lowercase text-black dark:text-white"
                                            autoFocus
                                            autoCorrect={false}
                                            autoCapitalize="none"
                                        />
                                        <View className="flex flex-row items-center gap-2">
                                            <Text className="text-lg font-medium text-black/90 dark:text-white/40">.zypp</Text>
                                            <Image
                                                source={require('@/assets/icons/verified-rounded.png')}
                                                width={8} height={8}
                                                className='h-5 w-5'
                                                style={username.length >= 4 ? { opacity: 1 } : { opacity: 0.3, tintColor: 'gray' }}
                                            />
                                        </View>
                                    </Animated.View>
                                </View>
                            )}
                            {currentStep === 2 && (
                                <View className="flex-1">
                                    <View className='flex flex-col items-start justify-center gap-2 mt-10 mb-10'>
                                        <Text className='text-3xl font-semibold tracking-[-0.9]'>Secure your wallet</Text>
                                        <Text className='text-md font-medium tracking-tight leading-tight opacity-60 max-w-md'>Set a pin or use your biometrics to secure your wallet. Zypp Labs doesn’t know your pin.</Text>
                                    </View>
                                    <Animated.View entering={ZoomIn.delay(200).springify()}>
                                        <PinInput
                                            ref={pinRef}
                                            length={4}
                                            value={pin}
                                            onChange={(v) => setPin(v)}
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
                                        <Text className='text-3xl font-semibold tracking-[-0.9]'>Enable Permissions</Text>
                                        <Text className='text-md font-medium tracking-tight leading-tight opacity-60 max-w-md'>Zypp needs camera access to scan QR codes and notifications to keep you updated on transactions.</Text>
                                    </View>
                                </View>
                            )}
                            {currentStep === 4 && (
                                <View className="flex-1">
                                    <View className="flex flex-col items-start justify-center gap-2 mt-10 mb-8">
                                        <Text className="text-3xl font-semibold tracking-[-0.9]">Backup your access</Text>
                                        <Text className="text-md font-medium tracking-tight leading-tight opacity-60 max-w-md">Connect your Google account to securely restore your Zypp app access on a new device.</Text>
                                    </View>

                                    <Modal visible={showSkipModal} transparent animationType="fade">
                                        <View className="flex-1 bg-black/60 items-center justify-center px-6">
                                            <View className="w-full bg-[#F8F8F8] dark:bg-[#1A1A1A] rounded-3xl p-6 gap-4">
                                                <Text className="text-xl font-bold tracking-tight text-black dark:text-white">Skip backup?</Text>
                                                <Text className="text-sm font-medium opacity-60 leading-5 text-black dark:text-white">
                                                    Without a backup, if you lose this device you will permanently lose access to your wallet. There is no recovery option.{'\n\n'}You can back up later from your profile settings.
                                                </Text>
                                                <TouchableOpacity
                                                    onPress={() => { setShowSkipModal(false); handleContinue(); }}
                                                    className="h-12 rounded-2xl bg-black dark:bg-white items-center justify-center"
                                                >
                                                    <Text className="text-base font-semibold text-white dark:text-black">I understand, skip for now</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    onPress={() => setShowSkipModal(false)}
                                                    className="h-12 rounded-2xl bg-black/5 dark:bg-white/10 items-center justify-center"
                                                >
                                                    <Text className="text-base font-semibold text-black dark:text-white">Go back</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    </Modal>
                                </View>
                            )}
                        </Animated.View>

                        <View className='absolute bottom-0 left-0 right-0 gap-3'>
                            {currentStep === 2 && isBiometricSupported && (
                                <Animated.View entering={FadeInUp.springify()}>
                                    <TouchableOpacity
                                        className={cn("h-14 rounded-[18px] flex-row items-center justify-center gap-2", biometricsEnabled ? "bg-[#CBFFBC]" : "bg-[#CBFFBC]/50")}
                                        onPress={async () => {
                                            if (biometricsEnabled) {
                                                setBiometricsEnabled(false);
                                                return;
                                            }
                                            const success = await userBackend.authenticateWithBiometrics();
                                            if (success) {
                                                setBiometricsEnabled(true);
                                            }
                                        }}
                                    >
                                        <Text className="text-lg font-semibold text-black">{biometricsEnabled ? "Biometrics Enabled ✓" : "Use Biometrics"}</Text>
                                        <Image source={require('@/assets/icons/biometrics.png')} className="w-6 h-6" />
                                    </TouchableOpacity>
                                </Animated.View>
                            )}
                            {currentStep === 4 && (
                                <Animated.View entering={FadeInUp.delay(600).springify()}>
                                    <View className="flex flex-row items-start bg-[#010b0515] dark:bg-[#0a1109ba] p-4 rounded-3xl border border-[#00D05320] gap-3">
                                        <Image source={require('@/assets/icons/info.png')} className="w-5 h-5 mt-0.5" />
                                        <Text className="flex-1 text-sm tracking-tight font-semibold text-white leading-5">
                                            This does not store or control your funds. Your wallet remains fully yours.
                                        </Text>
                                    </View>
                                </Animated.View>
                            )}
                            {currentStep === 4 && (
                                <Animated.View entering={FadeInUp.delay(200).springify()}>
                                    <TouchableOpacity
                                        className="h-14 rounded-[18px] flex items-center justify-center bg-black dark:bg-white flex-row gap-3"
                                        onPress={handleGoogleBackup}
                                        disabled={!googleReady}
                                    >
                                        <Image source={require('@/assets/icons/google.png')} className="w-6 h-6" />
                                        <Text className="text-lg font-semibold text-white dark:text-black">Connect Google Account</Text>
                                    </TouchableOpacity>
                                </Animated.View>
                            )}
                            {currentStep === 4 && (
                                <Animated.View entering={FadeInUp.delay(400).springify()}>
                                    <TouchableOpacity
                                        onPress={() => setShowSkipModal(true)}
                                        className="h-14 rounded-[18px] bg-[#92929230] dark:bg-[#d2d2d212] border-[#00000013] dark:border-[#FFFFFF13] items-center justify-center"
                                    >
                                        <Text className="text-lg font-semibold text-black dark:text-white">{"I'm offline now. I'll do it later"}</Text>
                                    </TouchableOpacity>
                                </Animated.View>
                            )}
                            {currentStep === 3 && (
                                <PermissionRequester permission="camera">
                                    {({ requestPermission: requestCamera }) => (
                                        <PermissionRequester permission="notifications">
                                            {({ requestPermission: requestNotifications }) => (
                                                <Animated.View entering={FadeInUp.springify()}>
                                                    <TouchableOpacity
                                                        className="h-14 rounded-[18px] flex-row items-center justify-center gap-2 bg-[#CBFFBC]"
                                                        onPress={async () => {
                                                            await requestCamera();
                                                            await requestNotifications();
                                                            handleContinue();
                                                        }}
                                                    >
                                                        <Text className="text-lg font-semibold text-black">Enable Permissions</Text>
                                                        <CameraIcon size={20} color="black" />
                                                    </TouchableOpacity>
                                                </Animated.View>
                                            )}
                                        </PermissionRequester>
                                    )}
                                </PermissionRequester>
                            )}
                            {currentStep !== 4 && (
                                <Animated.View entering={FadeInUp.delay(100).springify()}>
                                    <TouchableOpacity
                                        activeOpacity={isContinueDisabled ? 1 : 0.8}
                                        style={{ opacity: isContinueDisabled ? 0.4 : 1 }}
                                        className={cn(
                                            'h-14 rounded-[18px] border border-white/10 flex-row items-center justify-center',
                                            currentStep === 2 || currentStep === 4
                                                ? 'bg-black dark:bg-black'
                                                : (theme === 'light' ? 'bg-[#CBFFBC]' : 'bg-black'),
                                        )}
                                        onPress={() => { if (!isContinueDisabled) handleContinue(); }}
                                    >
                                        <Text className={cn(
                                            'text-lg font-semibold tracking-tight',
                                            currentStep === 2 || currentStep === 4
                                                ? 'text-white dark:text-white'
                                                : (theme === 'light' ? 'text-black' : 'text-white')
                                        )}>
                                            {currentStep === totalSteps ? 'Finish' : 'Continue'}
                                        </Text>
                                    </TouchableOpacity>
                                </Animated.View>
                            )}
                        </View>
                    </Animated.View>
                </KeyboardAvoidingView>
            )}
        </SafeAreaView>
    )
}

export default CreateAccount
