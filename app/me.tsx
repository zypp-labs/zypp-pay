import { cn, useColorScheme } from "@/components/ui";
import { useNetworkConnection } from "@/hooks/useNetworkConnection";
import { useUserStore } from "@/store/useUserStore";
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Image, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const Me = () => {
  const theme = useColorScheme();
  const isDark = theme === "dark";
  const { isInternetReachable } = useNetworkConnection();
  const { refreshUser } = useUserStore();
  const [isOnline] = useState(true);

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (isInternetReachable) {
        await refreshUser();
      } else {
        Alert.alert(
          "You're currently offline. Online balances can't be loaded.",
        );
      }
    } catch {
      Alert.alert("An error occured and we're on it! Try again later.");
    } finally {
      setRefreshing(false);
    }
  }, [refreshUser, isInternetReachable]);

  return (
    <SafeAreaView
      className={cn("relative bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1")}
      edges={["top"]}
    >
      <View
        pointerEvents="none"
        className="absolute left-0 right-0 top-0 bottom-0"
      >
        {isDark ? (
          <Image
            source={require("@/assets/images/bottom-gradient-dark.png")}
            className="absolute bottom-0 w-full h-full"
            resizeMode="cover"
          />
        ) : (
          <Image
            source={require("@/assets/images/bottom-gradient.png")}
            className="absolute bottom-0 w-full h-full"
            resizeMode="cover"
          />
        )}
      </View>

      <ScrollView
        className="flex-1 px-6"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={isDark ? "#CBFFBC" : "#000"}
            colors={["#CBFFBC"]}
          />
        }
      ></ScrollView>
    </SafeAreaView>
  );
};

export default Me;
