import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  AppState,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { type Language, type Verse, verses } from "./verses";

const languageKey = "bible-quotes-language";
const seedKey = "randomNumber";
const millisecondsPerDay = 86_400_000;
const channelId = "daily-verse";

const colors = {
  paper: "#f5efe3",
  ink: "#24271e",
  muted: "#5c5b49",
  border: "#cfc6b4",
  active: "#343e2e",
  card: "#242f25",
  verse: "#fff5df",
  gold: "#e1be78",
  cardLine: "#756748",
};

const copy = {
  en: {
    brand: "Bible Quotes",
    heading: "Verse of the day",
    locale: "en-US",
    amen: "Amen.",
    quoteMarks: ["“", "”"],
  },
  sr: {
    brand: "Biblijski stihovi",
    heading: "Stih dana",
    locale: "sr-Latn-RS",
    amen: "Amin.",
    quoteMarks: ["„", "“"],
  },
};

const languageOptions: { code: Language; label: string }[] = [
  { code: "en", label: "English" },
  { code: "sr", label: "Srpski" },
];

function getCalendarDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / millisecondsPerDay;
}

async function showVerseNotification(verse: Verse) {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: "Daily verse",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const permissions = await Notifications.getPermissionsAsync();
  const { status } = permissions.granted
    ? permissions
    : await Notifications.requestPermissionsAsync();

  if (status !== "granted") return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });

  await Notifications.scheduleNotificationAsync({
    content: { title: verse.title, body: verse.quote, autoDismiss: false, sticky: true },
    trigger: Platform.OS === "android" ? { channelId } : null,
  });
}

function DailyVerse() {
  const { width } = useWindowDimensions();
  const [language, setLanguage] = useState<Language>("en");
  const [seed, setSeed] = useState<number | null>(null);
  const [date, setDate] = useState(() => new Date());
  const lastNotifiedDay = useRef<number | undefined>(undefined);
  const [fontsLoaded, fontError] = useFonts({
    "Cardo-Bold": require("./assets/fonts/Cardo-Bold.ttf"),
    "Cardo-Italic": require("./assets/fonts/Cardo-Italic.ttf"),
    "Cardo-Regular": require("./assets/fonts/Cardo-Regular.ttf"),
  });

  useEffect(() => {
    let mounted = true;

    async function loadPreferences() {
      try {
        const [[, savedLanguage], [, savedSeed]] = await AsyncStorage.multiGet([languageKey, seedKey]);
        if (!mounted) return;

        if (savedLanguage === "sr" || savedLanguage === "en") setLanguage(savedLanguage);

        const storedNumber = savedSeed === null ? NaN : Number(savedSeed);
        if (Number.isInteger(storedNumber) && storedNumber >= 0 && storedNumber < verses.en.length) {
          setSeed(storedNumber);
          return;
        }

        const newSeed = Math.floor(Math.random() * verses.en.length);
        await AsyncStorage.setItem(seedKey, String(newSeed));
        if (mounted) setSeed(newSeed);
      } catch {
        if (mounted) setSeed(0);
      }
    }

    void loadPreferences();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout>;

    function refreshDate() {
      clearTimeout(midnightTimer);
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      setDate(now);
      midnightTimer = setTimeout(refreshDate, nextMidnight.getTime() - now.getTime() + 100);
    }

    refreshDate();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshDate();
    });

    return () => {
      subscription.remove();
      clearTimeout(midnightTimer);
    };
  }, []);

  const day = getCalendarDay(date);
  const collection = verses[language];
  const verse = seed === null ? null : collection[((day + seed) % collection.length + collection.length) % collection.length];

  useEffect(() => {
    if (Platform.OS === "web" || !verse || lastNotifiedDay.current === day) return;
    lastNotifiedDay.current = day;
    void showVerseNotification(verse).catch((error) => console.warn("Could not show the verse notification.", error));
  }, [day, verse]);

  async function selectLanguage(nextLanguage: Language) {
    setLanguage(nextLanguage);
    try {
      await AsyncStorage.setItem(languageKey, nextLanguage);
    } catch {
      // Keep the selected language visible when storage is unavailable.
    }
  }

  const text = copy[language];
  const dateLabel = new Intl.DateTimeFormat(text.locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(date);
  const compact = width < 360;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      {verse && (fontsLoaded || fontError) && (
        <ScrollView contentContainerStyle={styles.scroll} style={styles.safeArea}>
          <View style={[styles.content, compact && styles.compactContent]}>
            <View style={styles.header}>
              <Text style={[styles.brand, compact && styles.compactBrand]}>{text.brand}</Text>
              <View style={styles.languageControl}>
                {languageOptions.map(({ code, label }) => (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: language === code }}
                    onPress={() => { void selectLanguage(code); }}
                    style={({ pressed }) => [
                      styles.languageButton,
                      language === code && styles.languageButtonSelected,
                      pressed && styles.languageButtonPressed,
                    ]}
                  >
                    <Text style={[styles.languageText, language === code && styles.languageTextSelected]}>
                      {code.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.intro}>
              <Text style={styles.date}>{dateLabel}</Text>
              <Text accessibilityRole="header" style={[styles.heading, compact && styles.compactHeading]}>
                {text.heading}
              </Text>
            </View>

            <View style={[styles.card, compact && styles.compactCard]}>
              <View style={styles.ornament} accessible={false}>
                <View style={styles.ornamentLine} />
                <Image source={require("./assets/verse-cross.png")} style={styles.cross} resizeMode="contain" />
                <View style={styles.ornamentLine} />
              </View>
              <Text selectable style={[styles.verse, compact && styles.compactVerse]}>
                {text.quoteMarks[0]}{verse.quote}{text.quoteMarks[1]}
              </Text>
              <View style={styles.reference}>
                <Text style={styles.referenceText}>{verse.title}</Text>
              </View>
            </View>

            <Text style={styles.amen}>{text.amen}</Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <DailyVerse />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  scroll: {
    flexGrow: 1,
    alignItems: "center",
  },
  content: {
    width: "100%",
    maxWidth: 560,
    paddingHorizontal: 26,
    paddingTop: 14,
    paddingBottom: 32,
  },
  compactContent: {
    paddingHorizontal: 19,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  brand: {
    flex: 1,
    fontFamily: "Cardo-Bold",
    fontSize: 25,
    color: colors.ink,
  },
  compactBrand: {
    fontSize: 22,
  },
  languageControl: {
    flexDirection: "row",
    padding: 2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 7,
  },
  languageButton: {
    minWidth: 42,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 7,
    borderRadius: 4,
  },
  languageButtonSelected: {
    backgroundColor: colors.active,
  },
  languageButtonPressed: {
    opacity: 0.72,
  },
  languageText: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    color: colors.ink,
  },
  languageTextSelected: {
    color: colors.verse,
  },
  intro: {
    paddingTop: 28,
    paddingBottom: 20,
  },
  date: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1.5,
    color: colors.muted,
  },
  heading: {
    marginTop: 5,
    fontFamily: "Cardo-Bold",
    fontSize: 43,
    color: colors.ink,
    letterSpacing: -1.2,
  },
  compactHeading: {
    fontSize: 37,
  },
  card: {
    paddingHorizontal: 28,
    paddingTop: 15,
    paddingBottom: 25,
    borderWidth: 1,
    borderColor: colors.cardLine,
    borderRadius: 12,
    backgroundColor: colors.card,
  },
  compactCard: {
    paddingHorizontal: 20,
  },
  ornament: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    columnGap: 8,
    marginBottom: 11,
  },
  ornamentLine: {
    width: 36,
    height: 1,
    backgroundColor: colors.cardLine,
  },
  cross: {
    width: 72,
    height: 72,
  },
  verse: {
    fontFamily: "Cardo-Regular",
    fontSize: 30,
    lineHeight: 39,
    color: colors.verse,
  },
  compactVerse: {
    fontSize: 26,
    lineHeight: 34,
  },
  reference: {
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.cardLine,
  },
  referenceText: {
    fontFamily: "Cardo-Bold",
    fontSize: 19,
    color: colors.gold,
  },
  amen: {
    alignSelf: "center",
    marginTop: 20,
    fontFamily: "Cardo-Italic",
    fontSize: 22,
    color: colors.muted,
  },
});
