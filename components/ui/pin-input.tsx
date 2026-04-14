import { useColorScheme } from "@/hooks/useColorScheme";
import React, { useRef } from "react";
import {
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Text } from "./text";
import { cn } from "./utils/cn";

type PinInputProps = {
  length?: number;
  value?: string;
  onChange?: (v: string) => void;
  onComplete?: (v: string) => void;
  autoFocus?: boolean;
  secure?: boolean;
  testID?: string;
};

export default function PinInput({
  length = 4,
  value = "",
  onChange,
  onComplete,
  autoFocus = false,
  secure = true,
  testID,
}: PinInputProps) {
  const colorScheme = useColorScheme();
  const inputRef = useRef<TextInput>(null);

  const handlePress = () => {
    inputRef.current?.focus();
  };

  const handleChangeText = (text: string) => {
    const numericText = text.replace(/\D/g, "").slice(0, length);
    onChange?.(numericText);
    if (numericText.length === length) {
      onComplete?.(numericText);
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={handlePress}
      style={styles.container}
      testID={testID}
    >
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChangeText}
        keyboardType="number-pad"
        returnKeyType="done"
        textContentType="oneTimeCode"
        maxLength={length}
        autoFocus={autoFocus}
        style={styles.hiddenInput}
        caretHidden={true}
      />
      <View style={styles.boxesContainer}>
        {Array.from({ length }).map((_, i) => {
          const char = value[i];
          const isFocused = i === value.length || (i === length - 1 && value.length === length);

          return (
            <View
              key={i}
              className={cn(
                "w-16 h-16 rounded-xl border-2 justify-center items-center",
                colorScheme === "dark"
                  ? "bg-[#21212130] border-[#FFFFFF13]"
                  : "bg-[#D5D5D530] border-[#00000013]",
                isFocused && (colorScheme === "dark" ? "border-white/40" : "border-black/40"),
                char && (colorScheme === "dark" ? "bg-white/10" : "bg-black/10")
              )}
              style={i < length - 1 ? { marginRight: 12 } : {}}
            >
              <Text
                style={[
                  styles.digit,
                  { color: colorScheme === "dark" ? "white" : "black" },
                ]}
              >
                {char ? (secure ? "•" : char) : ""}
              </Text>
            </View>
          );
        })}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    height: 64,
  },
  hiddenInput: {
    position: "absolute",
    width: "100%",
    height: "100%",
    opacity: 0,
    zIndex: -1,
  },
  boxesContainer: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
    width: "100%",
    height: "100%",
  },
  digit: {
    fontSize: 36,
    fontWeight: "700",
  },
});
