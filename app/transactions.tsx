import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  View,
  Image,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import React, { useState, useEffect, useCallback } from "react";
import { useColorScheme, Text } from "@/components/ui";
import { router, useFocusEffect } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { ChevronLeft } from "lucide-react-native";
import { getLocalTransactions } from "@/backend/transaction";
import { Transaction, TransactionStatus } from "@/types/transaction";
import { getPaymentStatusLabel } from "@/utils/payment-status-label";
import { cn } from "@/components/ui";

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

export default function TransactionsPage() {
  const insets = useSafeAreaInsets();
  const theme = useColorScheme();
  const isDark = theme === "dark";

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchTransactions = useCallback(async () => {
    const txs = await getLocalTransactions(100);
    setTransactions(txs);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchTransactions();
    }, [fetchTransactions]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchTransactions();
    setRefreshing(false);
  };

  const statusColor = (status: TransactionStatus) => {
    if (status === TransactionStatus.CONFIRMED) return "#21fe72";
    if (status === TransactionStatus.FAILED) return "#ef4444";
    if (status === TransactionStatus.SHARED) return "#ef4444";
    return "#ffd149";
  };

  return (
    <View
      className="flex-1 bg-[#F8F8F8] dark:bg-[#0A0A0A]"
      style={{ paddingTop: insets.top }}
    >
      {/* Background gradient */}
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

      {/* Header */}
      <Animated.View
        entering={FadeInDown.duration(320).springify()}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: 12,
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            backgroundColor: isDark
              ? "rgba(255,255,255,0.07)"
              : "rgba(0,0,0,0.06)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ChevronLeft size={20} color={isDark ? "white" : "black"} />
        </TouchableOpacity>
        <Text
          style={{
            fontSize: 20,
            fontWeight: "700",
            color: isDark ? "white" : "black",
            letterSpacing: -0.5,
          }}
        >
          Transactions
        </Text>
      </Animated.View>

      {/* List */}
      {loading ? (
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator color={isDark ? "#CBFFBC" : "#204A14"} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 24,
            gap: 10,
          }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={isDark ? "#CBFFBC" : "#204A14"}
            />
          }
        >
          {transactions.length === 0 && (
            <View style={{ alignItems: "center", paddingTop: 80 }}>
              <Text
                style={{
                  color: isDark ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.3)",
                  fontSize: 15,
                  fontWeight: "500",
                }}
              >
                No transactions yet
              </Text>
            </View>
          )}
          {transactions.map((tx, i) => (
            <Animated.View
              key={tx.id}
              entering={FadeInDown.delay(i * 40)
                .duration(300)
                .springify()}
            >
              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: "/transaction/[id]",
                    params: { id: tx.id },
                  })
                }
                className="flex-row items-center justify-between p-4 rounded-[24px] bg-[#ffffff6d] dark:bg-[#0000005e]"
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
                    {tx.direction === "sent" ? "-" : "+"}${tx.amount.toFixed(2)}
                  </Text>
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
                </View>
              </TouchableOpacity>
            </Animated.View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
