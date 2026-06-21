import { useColorScheme } from "@/hooks/useColorScheme";
import React, { useRef, useEffect, forwardRef, useImperativeHandle } from "react";
import { StyleSheet, TextInput, Pressable, View } from "react-native";
import { Text } from "./text";
import { cn } from "./utils/cn";

type PinInputProps = {
  length?: number;
  value?: string;
  onChange?: (v: string) => void;
  onComplete?: (v: string) => void;
  autoFocus?: boolean;
  secure?: boolean;
  hideNumpad?: boolean;
  testID?: string;
};

export type PinInputRef = { focus: () => void };

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

const PinInput = forwardRef<PinInputRef, PinInputProps>(function PinInput(
  { length = 4, value = "", onChange, onComplete, autoFocus = false, secure = true, hideNumpad = false, testID },
  ref
) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const inputRef = useRef<TextInput>(null);

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
  }));

  useEffect(() => {
    if (autoFocus) {
      const t = setTimeout(() => inputRef.current?.focus(), 300);
      return () => clearTimeout(t);
    }
  }, [autoFocus]);

  const handleChangeText = (text: string) => {
    const clean = text.replace(/\D/g, "").slice(0, length);
    onChange?.(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  const handleKey = (key: string) => {
    if (key === "⌫") {
      onChange?.(value.slice(0, -1));
    } else if (key !== "") {
      if (value.length >= length) return;
      const next = value + key;
      onChange?.(next);
      if (next.length === length) onComplete?.(next);
    }
    inputRef.current?.focus();
  };

  return (
    <View testID={testID}>
      {/* PIN boxes + transparent TextInput overlaid on top */}
      <Pressable onPress={() => inputRef.current?.focus()} style={styles.boxesContainer}>
        <View style={styles.boxes}>
          {Array.from({ length }).map((_, i) => {
            const char = value[i];
            const isFocused =
              i === value.length || (i === length - 1 && value.length === length);
            return (
              <View
                key={i}
                className={cn(
                  "w-16 h-16 rounded-xl border-2 justify-center items-center",
                  isDark
                    ? "bg-[#21212130] border-[#FFFFFF13]"
                    : "bg-[#D5D5D530] border-[#00000013]",
                  isFocused && (isDark ? "border-white/40" : "border-black/40"),
                  char && (isDark ? "bg-white/10" : "bg-black/10")
                )}
                style={i < length - 1 ? { marginRight: 12 } : {}}
              >
                <Text style={[styles.digit, { color: isDark ? "white" : "black" }]}>
                  {char ? (secure ? "•" : char) : ""}
                </Text>
              </View>
            );
          })}
        </View>

        {/*
          TextInput sits on-screen (fully visible to UIKit) but transparent.
          Covers the boxes area so KAV scrolls to the right spot.
          This is the only reliable way to get iOS to show the keyboard.
        */}
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={handleChangeText}
          keyboardType="number-pad"
          maxLength={length}
          caretHidden
          style={styles.overlay}
        />
      </Pressable>

      {/* Built-in numpad — touch input, also refocuses TextInput to keep hw keyboard active */}
      {!hideNumpad && (
        <View style={styles.numpad}>
          {KEYS.map((key, i) => (
            <Pressable
              key={i}
              style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
              onPress={() => handleKey(key)}
              disabled={key === ""}
              accessibilityLabel={key === "⌫" ? "Delete" : key}
            >
              <Text
                style={[
                  styles.keyText,
                  { color: isDark ? "white" : "black" },
                  key === "⌫" && styles.backspaceText,
                ]}
              >
                {key}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
});

export default PinInput;

const styles = StyleSheet.create({
  boxesContainer: {
    height: 64,
    marginBottom: 28,
  },
  boxes: {
    flexDirection: "row",
    alignItems: "center",
    height: 64,
  },
  // Sits over the boxes — on-screen and in UIKit's responder chain,
  // but invisible because text and background are transparent.
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    color: "transparent",
    backgroundColor: "transparent",
  },
  digit: { fontSize: 36, fontWeight: "700" },
  numpad: {
    flexDirection: "row",
    flexWrap: "wrap",
    width: "100%",
  },
  key: {
    width: "33.33%",
    height: 68,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
  },
  keyPressed: { opacity: 0.4 },
  keyText: { fontSize: 26, fontWeight: "500" },
  backspaceText: { fontSize: 22 },
});
