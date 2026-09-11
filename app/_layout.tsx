import 'react-native-reanimated';
import '../global.css';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useColorScheme } from '@/hooks/useColorScheme';
import { ThemeProvider as UIThemeProvider } from '@/components/ui/theme';
import { ErrorBoundary } from '@/components/error-boundary';
import { syncEngine } from '@/backend/sync-engine';
import { initDB } from '@/db/local/schema';

// Prevent the splash screen from auto-hiding
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [dbLoaded, setDbLoaded] = useState(false);
  const [fontsLoaded] = useFonts({
    regular: require("../assets/fonts/Instrument_Sans/InstrumentSans-Regular.ttf"),
    avatar: require("../assets/fonts/Modak-Regular.ttf"),
    medium: require("../assets/fonts/Instrument_Sans/InstrumentSans-Medium.ttf"),
    semibold: require("../assets/fonts/Instrument_Sans/InstrumentSans-SemiBold.ttf"),
    bold: require("../assets/fonts/Instrument_Sans/InstrumentSans-Bold.ttf"),
    italic: require("../assets/fonts/Instrument_Sans/InstrumentSans-Italic.ttf"),
    regular_italic: require("../assets/fonts/Instrument_Sans/InstrumentSans-Italic.ttf"),
    medium_italic: require("../assets/fonts/Instrument_Sans/InstrumentSans-MediumItalic.ttf"),
    semibold_italic: require("../assets/fonts/Instrument_Sans/InstrumentSans-SemiBoldItalic.ttf"),
    bold_italic: require("../assets/fonts/Instrument_Sans/InstrumentSans-BoldItalic.ttf"),
  });


  useEffect(() => {
    async function initialize() {
      try {
        // 1. Initialize Database
        await initDB();
        setDbLoaded(true);

        // 2. Start Sync Engine (non-blocking — don't let it prevent app from loading)
        syncEngine.start().catch(err => console.warn('[Layout] SyncEngine start failed:', err));
      } catch (error) {
        console.error("Initialization error:", error);
        setDbLoaded(true); // still unblock the app
      }
    }

    if (fontsLoaded) {
      initialize();
    }
  }, [fontsLoaded]);

  useEffect(() => {
    if (fontsLoaded && dbLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, dbLoaded]);

  if (!fontsLoaded || !dbLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <NavigationThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <UIThemeProvider>
            <BottomSheetModalProvider>
              <ErrorBoundary>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="(auth)" />
                  <Stack.Screen name="index" />
                  <Stack.Screen name="me" />
                  <Stack.Screen name="transactions" />
                  <Stack.Screen name="transaction/[id]" />
                </Stack>
                <StatusBar style="auto" />
              </ErrorBoundary>
            </BottomSheetModalProvider>
          </UIThemeProvider>
        </NavigationThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
