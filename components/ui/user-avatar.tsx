import React from "react";
import { TouchableOpacity, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { Text } from "./text";
import { useUserStore } from "@/store/useUserStore";
import { router } from "expo-router";

export const UserAvatar = ({ handleShare }: any) => {
  const { user } = useUserStore();
  return (
    // <TouchableOpacity onPress={handleShare}>
    <TouchableOpacity onPress={() => router.push("/me")}>
      <Animated.View
        entering={ZoomIn.delay(200).duration(600)}
        style={{
          shadowColor: "#CBFFBC",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.3,
          shadowRadius: 8,
          elevation: 5,
        }}
      >
        <View
          className="w-12 h-12 rounded-[14px] items-center justify-center bg-[#CBFFBC]"
          style={{
            overflow: "hidden",
          }}
        >
          <View
            style={{
              position: "absolute",
              top: -10,
              left: -10,
              right: -10,
              bottom: -10,
              borderRadius: 24,
              borderWidth: 10,
              borderColor: "#CBFFBC",
              shadowColor: "#204A14",
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 1,
              shadowRadius: 3,
              elevation: 10,
            }}
          />
          <Text
            style={{ fontFamily: "avatar" }}
            className="text-[#204A14] font-avatar text-xl mt-1"
          >
            {user?.username ? `${user.username.substring(0, 1)}.z` : "?.?"}
          </Text>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
};
