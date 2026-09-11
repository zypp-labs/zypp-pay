import { SafeAreaView } from "react-native-safe-area-context";
import {
  Text as NativeText,
  View,
  Image,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Share,
} from "react-native";
import React, { useState, useCallback, useEffect, useRef } from "react";
import { cn, useColorScheme, Text } from "@/components/ui";
import { ChevronRightIcon } from "lucide-react-native";
import { useUserStore } from "@/store/useUserStore";
import { router, useFocusEffect } from "expo-router";
import Animated, {
  FadeInDown,
  FadeInRight,
  ZoomIn,
  FadeIn,
  FadeInUp,
} from "react-native-reanimated";
import {
  getLocalTransactions,
  retryFailedTransaction,
} from "@/backend/transaction";
import { Transaction, TransactionStatus } from "@/types/transaction";
import { getPaymentStatusLabel } from "@/utils/payment-status-label";
import NetInfo from "@react-native-community/netinfo";
import PinInput, { PinInputRef } from "@/components/ui/pin-input";
import { useNetworkConnection } from "@/hooks/useNetworkConnection";
import { UserAvatar } from "@/components/ui/user-avatar";
import ViewShot, { captureRef } from "react-native-view-shot";
import QRCodeStyled from "react-native-qrcode-styled";
import { QRPayloadType, ReceivePayload } from "@/types";

const Wallet = () => {
  const theme = useColorScheme();
  const isDark = theme === "dark";
  const {
    user,
    logout,
    refreshUser,
    initializeUSDC,
    delegateUSDC,
    isActionLoading,
  } = useUserStore();
  const [qrData, setQrData] = useState<string>("");
  const shareCardRef = useRef<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [showDelegateModal, setShowDelegateModal] = useState(false);
  const [localTransactions, setLocalTransactions] = useState<Transaction[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [showPinInput, setShowPinInput] = useState(false);
  const [pin, setPin] = useState("");
  const [pendingAction, setPendingAction] = useState<
    "init" | "delegate" | null
  >(null);
  const pinRef = useRef<PinInputRef>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(!!state.isConnected && !!state.isInternetReachable);
    });
    return () => unsubscribe();
  }, []);

  const fetchTransactions = useCallback(async () => {
    const txs = await getLocalTransactions(4);
    setLocalTransactions(txs);
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchTransactions();
    }, [fetchTransactions]),
  );

  useEffect(() => {
    const hasPending = localTransactions.some(
      (tx) =>
        tx.status === TransactionStatus.SHARED ||
        tx.status === TransactionStatus.RELAYED ||
        tx.status === TransactionStatus.PENDING_RECEIVED,
    );
    if (!hasPending) return;

    const interval = setInterval(fetchTransactions, 3000);
    return () => clearInterval(interval);
  }, [localTransactions, fetchTransactions]);

   useEffect(() => {
    if (user) {
      const payload: ReceivePayload = {
        t: QRPayloadType.RECEIVE,
        u: {
          p: user.id,
          z: user.zyppId,
          n: 1, // Devnet
          v: 1
        }
      };
      const base64 = Buffer.from(JSON.stringify(payload)).toString('base64');
      setQrData(`zypp.pay/r/${base64}`);
    }
  }, [user]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (isOnline) {
        await Promise.all([refreshUser(), fetchTransactions()]);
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
  }, [refreshUser, fetchTransactions, isOnline]);

  const handleSetupUSDC = async (confirmedPin?: string) => {
    setIsLoading(true);
    try {
      const result = await initializeUSDC(confirmedPin ?? pin);
      setShowSetupModal(false);
      if (result.status === "queued") {
        Alert.alert(
          "Offline",
          "You are currently offline. The USDC account setup will be processed automatically when you're back online.",
        );
      } else {
        Alert.alert("Success", "USDC account initialized on-chain!");
      }
    } catch (error) {
      Alert.alert("Error", (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelegate = async (confirmedPin?: string) => {
    setIsLoading(true);
    try {
      await delegateUSDC(confirmedPin ?? pin);
      setShowDelegateModal(false);
      Alert.alert(
        "Success",
        "USDC spending authority delegated to Relayer! You can now pay gasless/offline.",
      );
      await refreshUser();
    } catch (error) {
      Alert.alert("Error", (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          setIsLoading(true);
          try {
            await logout();
            router.replace("/");
          } finally {
            setIsLoading(false);
          }
        },
      },
    ]);
  };

  const handleRetryTransaction = async (txId: string) => {
    setIsLoading(true);
    try {
      await retryFailedTransaction(txId);
      Alert.alert(
        "Retrying",
        "Transaction has been re-queued and will sync automatically.",
      );
      await onRefresh();
    } catch (error) {
      Alert.alert("Retry Failed", (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const editZyppID = () => {
    Alert.prompt(
      "Enter your 4-digit pin",
      "",
      () => {
        Alert.prompt("Enter in your new username", "", () => {}, "plain-text");
      },
      "secure-text",
    );
  };

  const handleShare = async () => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const uri = await captureRef(shareCardRef, { format: "png", quality: 1 });
      await Share.share({ url: uri, message: `Pay me on Zypp Pay` });
    } catch (e) {
      console.error("[Share] Failed:", e);
      await Share.share({ message: `Pay me on Zypp: ${qrData}` });
    }
  };

  // Transaction List
  const transactionsToDisplay = localTransactions;

  const formatDate = (ts: number) => {
    return new Date(ts)
      .toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
      .replace(",", " at");
  };

  return (
    <SafeAreaView
      className={cn("relative bg-[#F8F8F8] dark:bg-[#0A0A0A] flex-1")}
      edges={["top", "right"]}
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
      >
        {/* Header */}
        <Animated.View
          entering={FadeInDown.duration(600).springify()}
          className="flex-row items-center justify-between mt-4"
        >
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              className="flex-row items-center gap-1"
              onPress={editZyppID}
            >
              <Text className="text-xl font-bold tracking-tight">
                {user?.zyppId || "guest.zypp"}
              </Text>
              {isDark ? (
                <Image
                  source={require("@/assets/icons/edit-dark.png")}
                  className="w-5 h-5"
                />
              ) : (
                <Image
                  source={require("@/assets/icons/edit-light.png")}
                  className="w-5 h-5"
                />
              )}
            </TouchableOpacity>
            {!isOnline && (
              <View className="bg-orange-500/20 px-2 py-0.5 rounded-full border border-orange-500/30">
                <Text className="text-[10px] font-bold text-orange-500 uppercase">
                  Offline
                </Text>
              </View>
            )}
          </View>
          <View className="flex-row items-center gap-4">
            {/* <TouchableOpacity onPress={handleLogout} disabled={isLoading}>
              {isLoading ? (
                <ActivityIndicator
                  size={20}
                  color={isDark ? "white" : "black"}
                />
              ) : (
                <LogOutIcon
                  size={20}
                  strokeWidth={2}
                  color={isDark ? "white" : "black"}
                  opacity={0.8}
                />
              )}
            </TouchableOpacity> */}
            <UserAvatar handleShare={handleShare} />
          </View>
        </Animated.View>

        {/* Title */}
        <Animated.View
          entering={FadeInDown.delay(200).duration(600).springify()}
          className="items-center mt-8"
        >
          <Text className="text-lg font-semibold opacity-60">Wallet</Text>
        </Animated.View>

        {/* Balance */}
        <Animated.View
          entering={ZoomIn.delay(400).duration(800).springify()}
          className="items-center mt-10"
        >
          <Text className="text-lg font-medium opacity-40">
            Available balance
          </Text>
          <View className="flex-row items-baseline mt-1">
            <NativeText
              style={{
                fontFamily: "ui-rounded",
                fontSize: 68,
                fontWeight: "700",
                letterSpacing: -2.5,
                lineHeight: 76,
                color: theme === "dark" ? "white" : "black",
              }}
            >
              ${((user?.usdcBalance ?? 0) - (user?.lockedUsdc ?? 0)).toFixed(2)}
            </NativeText>
            {/* <Text className="text-xl font-semibold opacity-40 ml-2">USDC</Text> */}
          </View>

          {/* Pending/Locked Info */}
          {(user?.lockedUsdc !== 0 || user?.pendingUsdc !== 0) && (
            <View className="flex-row gap-4 mt-1">
              {user?.lockedUsdc !== 0 && (
                <View className="flex-row items-center gap-1">
                  <View className="w-1.5 h-1.5 rounded-full dark:bg-red-400 bg-red-600" />
                  <Text className="text-xs font-semibold dark:text-red-400 text-red-600">
                    -${user?.lockedUsdc.toFixed(2)} locked
                  </Text>
                </View>
              )}
              {user?.pendingUsdc !== 0 && (
                <View className="flex-row items-center gap-1">
                  <View className="w-1.5 h-1.5 rounded-full dark:bg-green-400 bg-green-600" />
                  <Text className="text-xs font-semibold dark:text-green-400 text-green-600">
                    +${user?.pendingUsdc.toFixed(2)} pending
                  </Text>
                </View>
              )}
            </View>
          )}

          <Animated.View
            entering={FadeInDown.delay(500).duration(600).springify()}
            className="flex-row items-center mt-2 bg-black/5 dark:bg-white/5 px-4 py-1.5 rounded-full"
          >
            <Text className="text-sm font-semibold opacity-50">
              {user?.confirmedBalance.toFixed(4) || "0.0000"} SOL
            </Text>
          </Animated.View>

          {/* Action Buttons */}
          <View className="flex-row gap-4 mt-12">
            <Animated.View
              entering={FadeInRight.delay(600).duration(600).springify()}
              className="flex-1"
            >
              <TouchableOpacity
                className="flex-1 flex-row items-center justify-center h-14 rounded-3xl bg-[#7CBB6B] dark:bg-[#253222] gap-2"
                onPress={() => router.push("/(tabs)/send")}
              >
                <Image
                  source={require("@/assets/icons/pay-dark.png")}
                  className="w-5 h-5 dark:tint-[#6BC054]"
                  style={
                    theme === "dark"
                      ? { tintColor: "#6BC054" }
                      : { tintColor: "#000" }
                  }
                />
                <Text className="text-lg font-semibold text-black dark:text-[#6BC054]">
                  Send
                </Text>
              </TouchableOpacity>
            </Animated.View>
            <Animated.View
              entering={FadeInRight.delay(700).duration(600).springify()}
              className="flex-1"
            >
              <TouchableOpacity
                className="flex-1 flex-row items-center justify-center h-14 rounded-3xl bg-[#7CBB6B] dark:bg-[#253222] gap-2"
                onPress={() => router.push("/(tabs)/receive")}
              >
                <Image
                  source={require("@/assets/icons/receive-dark.png")}
                  className="w-5 h-5 dark:tint-[#6BC054]"
                  style={
                    theme === "dark"
                      ? { tintColor: "#6BC054" }
                      : { tintColor: "#000" }
                  }
                />
                <Text className="text-lg font-semibold text-black dark:text-[#6BC054]">
                  Receive
                </Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
          {/* Setup USDC Button (if not initialized) */}
          {!user?.usdcInitialized && (
            <Animated.View
              entering={FadeInDown.delay(600).springify()}
              className="mt-3 w-full"
            >
              <TouchableOpacity
                onPress={() => {
                  setPendingAction("init");
                  setShowPinInput(true);
                }}
                disabled={isLoading}
                className="h-14 rounded-3xl bg-[#CBFFBC] flex-row items-center justify-center gap-2"
              >
                <Image
                  source={require("@/assets/icons/verified-rounded.png")}
                  className="w-5 h-5 tint-[#4ADE80]"
                  style={{ tintColor: "#000" }}
                />
                <Text className="text-lg font-semibold text-black">
                  Setup USDC Account
                </Text>
              </TouchableOpacity>
              <Text className="text-sm font-medium text-center mt-2 opacity-30 px-10">
                Requires a small SOL fee for on-chain rent.
              </Text>
            </Animated.View>
          )}

          {/* Delegate Authority Button (if initialized but not delegated) */}
          {user?.usdcInitialized && (user?.usdcDelegatedAmount || 0) === 0 && (
            <Animated.View
              entering={FadeInDown.delay(650).springify()}
              className="mt-3 w-full"
            >
              <TouchableOpacity
                onPress={() => {
                  setShowDelegateModal(true);
                }}
                disabled={isLoading}
                className="h-14 rounded-3xl bg-[#7CBB6B] flex-row items-center justify-center gap-2"
              >
                <Image
                  source={require("@/assets/icons/verified-rounded.png")}
                  className="w-5 h-5 tint-black"
                  style={{ tintColor: "#000" }}
                />
                <Text className="text-lg font-semibold text-black">
                  Activate Gasless/Offline
                </Text>
              </TouchableOpacity>
              <Text className="text-sm font-medium text-center mt-2 opacity-30 px-10">
                Delegates a spend limit to the relayer for offline use.
              </Text>
            </Animated.View>
          )}
        </Animated.View>

        {/* Transaction History Header */}
        <Animated.View
          entering={FadeInDown.delay(800).duration(600).springify()}
          className="flex-row items-center justify-between mt-10 mb-6"
        >
          <Text className="text-xl font-semibold">Transaction History</Text>
          <TouchableOpacity
            className="flex-row items-center gap-1"
            onPress={() => router.push("/transactions")}
          >
            <Text className="text-[#4ADE80] font-semibold">See all</Text>
            <ChevronRightIcon size={18} color="#4ADE80" />
          </TouchableOpacity>
        </Animated.View>

        {/* Transaction List */}
        <View className="gap-3 pb-32">
          {transactionsToDisplay.length > 0 ? (
            transactionsToDisplay.map((tx: any, index: number) => (
              <Animated.View
                key={tx.id}
                entering={FadeInDown.delay(900 + index * 100)
                  .duration(600)
                  .springify()}
              >
                <TouchableOpacity
                  className="flex-row items-center justify-between p-4 rounded-[24px] bg-[#ffffff6d] dark:bg-[#0000005e]"
                  onPress={() =>
                    router.push({
                      pathname: "/transaction/[id]",
                      params: { id: tx.id },
                    })
                  }
                  activeOpacity={0.75}
                >
                  <View className="flex-row items-center gap-3">
                    {isDark ? (
                      <Image
                        source={
                          tx.direction === "sent"
                            ? require("@/assets/icons/arrow-up-fill-dark.png")
                            : require("@/assets/icons/arrow-down-fill-dark.png")
                        }
                        className="w-8 h-8"
                        resizeMode="contain"
                      />
                    ) : (
                      <Image
                        source={
                          tx.direction === "sent"
                            ? require("@/assets/icons/arrow-up-fill.png")
                            : require("@/assets/icons/arrow-down-fill.png")
                        }
                        className="w-8 h-8"
                        resizeMode="contain"
                      />
                    )}
                    <View>
                      <Text className="text-base font-semibold">
                        {tx.direction === "sent"
                          ? "Transfer to "
                          : "Deposit from "}
                        {tx.direction === "sent"
                          ? (tx.metadata?.receiverZyppId ??
                            `${tx.receiver?.slice(0, 6)}...${tx.receiver?.slice(-4)}`)
                          : (tx.metadata?.senderZyppId ??
                            `${tx.sender?.slice(0, 6)}...${tx.sender?.slice(-4)}`)}
                      </Text>
                      <Text className="text-sm opacity-40 font-medium">
                        {formatDate(tx.timestamp)}
                      </Text>
                    </View>
                  </View>
                  <View className="items-end">
                    <Text className="text-base font-semibold">
                      {tx.direction === "sent" ? "-" : "+"}$
                      {tx.amount.toFixed(2)}
                    </Text>
                    <View className="items-end">
                      <Text
                        className={cn(
                          "text-[12px] font-semibold mt-0.5 uppercase",
                          tx.status === TransactionStatus.CONFIRMED
                            ? "text-[#21fe72]"
                            : tx.status === TransactionStatus.FAILED
                              ? "text-red-500"
                              : isDark
                                ? "text-[#ffd149]"
                                : "text-[#c59701]",
                        )}
                      >
                        {getPaymentStatusLabel(tx.status)}
                      </Text>
                      {tx.status === TransactionStatus.FAILED && (
                        <TouchableOpacity
                          onPress={() => handleRetryTransaction(tx.id)}
                          className="mt-1.5 bg-red-500/20 px-2 py-1 rounded-md"
                          disabled={isLoading}
                        >
                          <Text className="text-[10px] font-bold text-red-500 uppercase">
                            1-Tap Retry
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              </Animated.View>
            ))
          ) : (
            <Animated.View
              entering={FadeIn.delay(600).duration(800)}
              className="items-center justify-center py-12"
            >
              <Image
                source={require("@/assets/images/empty-2.png")}
                className="w-48 h-48"
              />
              <Text className="text-lg font-semibold opacity-30">
                Zypp a user some usdc
              </Text>
            </Animated.View>
          )}
        </View>
      </ScrollView>

      {/* Setup USDC Modal */}
      <Modal
        visible={showSetupModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowSetupModal(false)}
      >
        <View className="flex-1 justify-end bg-black/80">
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => !isLoading && setShowSetupModal(false)}
            className="flex-1"
          />
          <Animated.View
            entering={FadeInUp.duration(600).springify()}
            className={cn(
              "rounded-t-[40px] px-6 pt-2 pb-10",
              isDark ? "bg-[#0A0A0A]" : "bg-white",
            )}
          >
            {/* Handle */}
            <View className="items-center mb-8">
              <View className="w-12 h-1.5 rounded-full bg-gray-300 dark:bg-white/10" />
            </View>

            <View className="items-center mb-8">
              <Text className="text-2xl font-semibold text-center">
                Setup USDC Account
              </Text>
              <Text className="text-md font-medium opacity-60 text-center mt-2 px-4">
                Initialize your USDC stablecoin account on the Solana blockchain
                to start receiving payments.
              </Text>
            </View>

            {/* Account Details Card */}
            <View
              className={cn(
                "w-full rounded-[24px] p-6 mb-8",
                isDark ? "bg-[#1A1A1A]" : "bg-[#F5F5F5]",
              )}
            >
              <View className="flex-row justify-between items-center mb-4">
                <Text className="text-base font-medium opacity-40">
                  Network
                </Text>
                <Text className="text-base font-semibold">
                  {process.env.EXPO_PUBLIC_SOLANA_CLUSTER?.toLocaleUpperCase()}
                </Text>
              </View>
              <View className="flex-row justify-between items-center mb-4">
                <Text className="text-base font-medium opacity-40">Token</Text>
                <Text className="text-base font-semibold">
                  USDC (Stablecoin)
                </Text>
              </View>
              <View className="flex-row justify-between items-center">
                <Text className="text-base font-medium opacity-40">
                  Estimated Fee
                </Text>
                <Text className="text-base font-semibold text-[#7CBB6B]">
                  {(user?.confirmedBalance || 0) < 0.003
                    ? "FREE (Gasless)"
                    : "~0.002 SOL"}
                </Text>
              </View>
            </View>

            {/* Action Button */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setPendingAction("init");
                setShowPinInput(true);
              }}
              disabled={isLoading}
              className={cn(
                "w-full h-16 rounded-[24px] items-center justify-center flex-row gap-3",
                isLoading ? "bg-[#CBFFBC]/40" : "bg-[#CBFFBC]",
              )}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#000" />
              ) : (
                <>
                  <Text className="text-xl font-semibold tracking-tight text-black">
                    {user?.confirmedBalance === 0
                      ? "Initialize Gasless"
                      : "Initialize Now"}
                  </Text>
                  <Image
                    source={require("@/assets/icons/verified-rounded.png")}
                    className="w-5 h-5 tint-[#4ADE80] saturate-0"
                    style={{ tintColor: "#000" }}
                  />
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setShowSetupModal(false)}
              disabled={isLoading}
              className="mt-4 py-2 items-center"
            >
              <Text className="text-base font-semibold opacity-40">
                Maybe Later
              </Text>
            </TouchableOpacity>

            {/* Footer */}
            <View className="items-center mt-8">
              <View className="flex-row items-center gap-1">
                <Text
                  className={cn(
                    "text-sm font-medium tracking-tighter",
                    isDark ? "text-white/40" : "text-black/40",
                  )}
                >
                  Powered by
                </Text>
                <Image
                  source={
                    isDark
                      ? require("@/assets/images/zypplabs-dark.png")
                      : require("@/assets/images/zypplabs-light.png")
                  }
                  className="w-16 h-5 -mt-0.5"
                  resizeMode="contain"
                />
              </View>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* Delegate Authority Modal */}
      <Modal
        visible={showDelegateModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowDelegateModal(false)}
      >
        <View className="flex-1 items-center justify-center bg-black/70 px-5">
          <Animated.View
            entering={FadeInUp.duration(300).springify()}
            className="w-full bg-white dark:bg-[#141414] rounded-[32px] px-6 pt-8 pb-7"
          >
            <View className="w-16 h-16 rounded-full bg-[#CBFFBC]/20 items-center justify-center mb-6">
              <Image
                source={require("@/assets/icons/verified-rounded.png")}
                className="w-8 h-8"
                style={{ tintColor: "#4ADE80" }}
              />
            </View>

            <Text className="text-[22px] font-bold tracking-tight mb-2">
              Activate Gasless
            </Text>
            <Text className="text-sm font-medium leading-[22px] opacity-50 mb-7">
              Authorizes the Zypp Relayer to submit your payments on-chain and
              cover SOL gas fees on your behalf — up to $1,000 USDC.
            </Text>

            <View className="gap-3">
              <TouchableOpacity
                onPress={() => {
                  setShowDelegateModal(false);
                  setPendingAction("delegate");
                  setShowPinInput(true);
                }}
                disabled={isLoading}
                activeOpacity={0.85}
                className="h-14 rounded-[18px] bg-[#CBFFBC] items-center justify-center"
              >
                <Text className="text-base font-semibold text-black">
                  Authorize Relayer
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowDelegateModal(false)}
                disabled={isLoading}
                activeOpacity={0.7}
                className="h-14 rounded-[18px] bg-black/5 dark:bg-white/5 items-center justify-center"
              >
                <Text className="text-base font-semibold opacity-40">
                  Maybe Later
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* PIN Input Modal */}
      <Modal
        visible={showPinInput}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowPinInput(false)}
        onShow={() => pinRef.current?.focus()}
      >
        <View className="flex-1 items-center justify-center bg-black/60 px-6">
          <View className="w-full bg-white dark:bg-[#1A1A1A] rounded-[32px] p-8 items-center">
            <Text className="text-2xl font-bold text-center mb-2">
              Enter PIN
            </Text>
            <Text className="text-base text-center opacity-60 mb-8">
              Please enter your PIN to authorize this action.
            </Text>

            {isLoading ? (
              <View className="items-center justify-center py-12 gap-4">
                <ActivityIndicator
                  size="large"
                  color={isDark ? "#CBFFBC" : "#000"}
                />
                <Text className="text-base font-semibold opacity-50">
                  {pendingAction === "init"
                    ? "Setting up USDC account…"
                    : "Authorizing relayer…"}
                </Text>
              </View>
            ) : (
              <>
                <PinInput
                  ref={pinRef}
                  length={4}
                  value={pin}
                  onChange={(v) => setPin(v)}
                  onComplete={async (v) => {
                    if (pendingAction === "init") await handleSetupUSDC(v);
                    else if (pendingAction === "delegate")
                      await handleDelegate(v);
                    setShowPinInput(false);
                    setPendingAction(null);
                    setPin("");
                  }}
                  secure={true}
                />

                <View className="w-full gap-3 mt-8">
                  <TouchableOpacity
                    onPress={async () => {
                      if (pendingAction === "init") await handleSetupUSDC(pin);
                      else if (pendingAction === "delegate")
                        await handleDelegate(pin);
                      setShowPinInput(false);
                      setPendingAction(null);
                      setPin("");
                    }}
                    className="h-14 rounded-3xl bg-[#CBFFBC] items-center justify-center"
                  >
                    <Text className="text-lg font-bold text-black">
                      Confirm
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setShowPinInput(false);
                      setPendingAction(null);
                      setPin("");
                    }}
                    className="h-14 rounded-3xl bg-black/5 dark:bg-white/5 items-center justify-center"
                  >
                    <Text className="text-lg font-semibold opacity-60">
                      Cancel
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Profile Share Card */}
      <View
        style={{ position: "absolute", top: 0, left: 0, opacity: 0 }}
        pointerEvents="none"
      >
        <ViewShot ref={shareCardRef} options={{ format: "png", quality: 1 }}>
          <View style={{ width: 400, height: 530 }}>
            <Image
              source={require("@/assets/images/zypp-tag-background.png")}
              style={{ position: "absolute", width: 400, height: 530 }}
              resizeMode="cover"
            />
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                paddingTop: 60,
              }}
            >
              <NativeText
                style={{
                  fontSize: 40,
                  fontWeight: "800",
                  color: "#0A1F05",
                  opacity: 0.83,
                  fontFamily: "avatar",
                  letterSpacing: -0.5,
                }}
              >
                {user?.zyppId}
              </NativeText>
              <NativeText
                style={{
                  fontSize: 18,
                  fontWeight: "600",
                  color: "#0A1F05",
                  marginTop: 4,
                  marginBottom: 28,
                }}
              >
                Scan to zypp me USDC!
              </NativeText>
              {qrData ? (
                <View
                  style={{
                    backgroundColor: "white",
                    borderRadius: 24,
                    padding: 16,
                  }}
                >
                  <QRCodeStyled
                    data={qrData}
                    size={300}
                    pieceScale={0.8}
                    pieceCornerType="rounded"
                    pieceBorderRadius={2.9}
                    color="#000000"
                    {...({ errorCorrectionLevel: "Q" } as any)}
                    outerEyesOptions={{ borderRadius: 19.5 }}
                    innerEyesOptions={{ borderRadius: 8 }}
                    logo={{
                      href: require("@/assets/images/qr-zypp.png"),
                      padding: 6,
                      scale: 1.3,
                    }}
                  />
                </View>
              ) : null}
            </View>
          </View>
        </ViewShot>
      </View>
    </SafeAreaView>
  );
};

export default Wallet;
