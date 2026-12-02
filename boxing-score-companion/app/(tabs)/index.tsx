import { BUTTON_SHADOW, SMALL_BUTTON_SHADOW } from '../../constants/button-shadow';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Device from 'expo-device';
import { FontAwesome6, Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SavedCard from '../components/savedCard';
import LandscapeSavedCard from '../components/landscapeSavedCard';
import LandscapeNativeAd from '../components/landscapeNativeAd';
import PortraitNativeAd from '../components/portraitNativeAd';
import { LANDSCAPE_CARD_LIST_BOTTOM_PADDING, LANDSCAPE_CARD_MIN_HEIGHT } from '../../constants/landscape-card';
import { StatusBar } from 'expo-status-bar';
import { useResponsiveLayout } from '../../hooks/use-responsive-layout';
import type { MatchDescription, MatchRating } from '../../types/matchNotes';
import CollapsibleBannerAd from '../components/collapsibleBannerAd';
import StableCenteredModalFrame from '../components/stableCenteredModalFrame';
import ModalCloseButton, { ModalTitleHeader } from '../components/modalCloseButton';
import BlueScrollView from '../../components/blue-scroll-view';
import BlueTextInput from '../../components/blue-text-input';
import mobileAds, {
  AdEventType,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';
import {usePremium} from '../../contexts/PremiumContext';
import { adUnits } from '../../constants/adUnits';

const tIcon = require('../../assets/images/flatwhitet.png');

const SAVED_CARDS_KEY = 'savedScorecards';
const FREE_SCORECARD_LIMIT = 25;
const FEEDBACK_ENDPOINT = process.env.EXPO_PUBLIC_FEEDBACK_ENDPOINT ?? '';
const FEEDBACK_RECIPIENT = 'syrus@consonant.software';''

const ABOUT_SOCIAL_ACCOUNTS = [
  { label: 'Boxing Score Companion', instagram: 'boxingscoreapp', twitter: 'boxingscoreapp' },
  { label: 'Consonant Software', instagram: 'consonantsoftware', twitter: 'consonantsoft' },
  { label: 'Personal', instagram: 'oh.syrus', twitter: 'oh_syrus' },
];

const SOCIAL_PLATFORMS = [
  { key: 'instagram', label: 'Instagram', icon: 'logo-instagram', baseUrl: 'https://www.instagram.com/' },
  { key: 'twitter', label: 'X', baseUrl: 'https://x.com/' },
] as const;

const SPECIAL_THANKS: {
  name: string;
  twitter?: string;
  youtube?: string;
  instagram?: string;
  tiktok?: string;
  facebook?: { page: string; url: string };
  spotify?: { artist: string; url: string };
}[] = [
  { name: 'My father, for introducing me to boxing' },
  { name: 'My cousin, Derrick van Linton II, for introducing to software. RIP 1981-2026' },
  { name: 'Carmine Martinez' },
  { name: 'Michael Delarosa and his beautiful family' },
  {
    name: 'Jaz Hannah-Melvin',
    spotify: { artist: 'Jaz Perignon', url: 'https://open.spotify.com/artist/2Rw3EZH710W7FLlxDowVS2' },
  },
  {
    name: 'Aasin "Ace" Baker of Billionaire Boxing TV',
    twitter: 'billionboxingtv',
    youtube: 'BILLIONAIREBOXINGTV',
    instagram: 'billionaireboxingtv',
    tiktok: 'billionaireboxingtv',
    facebook: {
      page: 'Billionaire Boxing TV',
      url: 'https://www.facebook.com/profile.php?id=61579439153265',
    },
    spotify: { artist: 'PAYACE', url: 'https://open.spotify.com/artist/1saahqRZpyOgNhCdULBXiv' },
  },
  { name: 'Doom', twitter: 'SamuraiiDoom', youtube: 'theboxingcollect1ve'},
  { name: 'Jay of the Delusional Podcast', twitter: 'DTBJay3x', youtube: 'D3lusi0nal997' },
  { name: 'Rome', twitter: 'Rome_Network' },
  { name: 'Rude', twitter: 'RudeChildV' },
  { name: 'Monsoor', twitter: 'Monsoor_9' },
  { name: 'Alexia of Beauty in Boxing Media', twitter: 'AlexiaApples' },
  { name: 'Peace', twitter: 'ohhpeace_boxing' },
  { name: 'Joe Leary', twitter: 'Finesse2286' },
  { name: 'Ron', twitter: 'MakerClimbAxe' },
  { name: 'Blunts and Boxing', twitter: 'BluntsAndBoxing' },
  { name: 'Flossy', twitter: 'InEdWeTrust_98' },
  { name: 'Fatpops', twitter: 'fatpopps' },
];

const THANKS_SOCIAL_PLATFORMS = [
  SOCIAL_PLATFORMS[1],
  { key: 'youtube', label: 'YouTube', icon: 'logo-youtube', baseUrl: 'https://www.youtube.com/@' },
  SOCIAL_PLATFORMS[0],
  { key: 'tiktok', label: 'TikTok', icon: 'logo-tiktok', baseUrl: 'https://www.tiktok.com/@' },
] as const;

async function openSocialProfile(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Unable to open link', 'Please try again.');
  }
}

type Scorecard = {
  id: number;
  fighter1: string;
  fighter2: string;
  fighter1Score: number | string;
  fighter2Score: number | string;
  fighter1KD: number;
  fighter2KD: number;
  fighter1Pen: number;
  fighter2Pen: number;
  rounds: number;
  gender?: "idk" | "mens" | "womens";
  weight?: number | "200+";
  fightDate?: string;
  savedScores?: string;
  rating?: MatchRating;
  description?: MatchDescription;
};

export default function HomeScreen() {
  const router = useRouter();
  const { savedScorecard } = useLocalSearchParams();
  const lastSavedScorecard = useRef<string | null>(null);
  const [savedCards, setSavedCards] = useState<Scorecard[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [hasLoadedSavedCards, setHasLoadedSavedCards] = useState(false);
  const { isLandscape, insets, width, contentWidth, contentHeight, height, sy, scale } = useResponsiveLayout();
  const [adsReady, setAdsReady] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [settingsModalPage, setSettingsModalPage] = useState<'menu' | 'feedback' | 'about' | 'thanks'>('menu');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [isSendingFeedback, setIsSendingFeedback] = useState(false);
  const [scorecardLimitModalVisible, setScorecardLimitModalVisible] = useState(false);
  const [isRewardedAdLoading, setIsRewardedAdLoading] = useState(false);
  const rewardedAdCleanupRef = useRef<(() => void) | null>(null);
  const {isPremium, purchasePremium, restorePurchases, removePremiumForTesting} = usePremium();
  const hasReachedFreeScorecardLimit = !isPremium && savedCards.length >= FREE_SCORECARD_LIMIT;
  const isScrollableSettingsPage = settingsModalPage === 'about' || settingsModalPage === 'thanks';

  useEffect(() => {
    let mounted = true;

    mobileAds()
      .initialize()
      .then(() => {
        if (mounted) setAdsReady(true);
      })
      .catch((error) => {
        console.warn('AdMob initialization failed:', error);
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => () => rewardedAdCleanupRef.current?.(), []);

  const portraitTitleTop = 61 * sy;
  const portraitTitleHeight = 105 * sy;
  const portraitCardsTop = 224 * sy;
  const searchBoxHeight = Math.max(44, 50 * scale);
  const portraitSearchTop = portraitTitleTop
    + portraitTitleHeight
    + (portraitCardsTop - portraitTitleTop - portraitTitleHeight - searchBoxHeight) / 2;

  const isAndroidLandscape = Platform.OS === 'android' && isLandscape;
  const androidLandscapeSideInset = Math.max(insets.left, 8);
  const androidLandscapeHeaderWidth = Math.max(
    0,
    width - androidLandscapeSideInset - Math.max(insets.right, 8),
  );
  const androidLandscapeRightOffset = isAndroidLandscape
    ? androidLandscapeSideInset
      - Math.max(insets.right, 8)
      + androidLandscapeHeaderWidth * 0.0025
    : undefined;
  const landscapeActionRight = androidLandscapeRightOffset ?? '1.25%';
  const landscapeLayoutHeight = isAndroidLandscape
    ? Math.max(0, height - insets.bottom - 16)
    : contentHeight;
  const landscapeVerticalGap = Math.min(12, Math.max(4, landscapeLayoutHeight * 0.02));
  const landscapeHeaderHeight = contentHeight * 0.23;
  const androidLandscapeSearchBoxHeight = Math.max(
    35,
    Math.min(
      searchBoxHeight,
      landscapeLayoutHeight
        - LANDSCAPE_CARD_MIN_HEIGHT
        - LANDSCAPE_CARD_LIST_BOTTOM_PADDING
        - 44
        - landscapeVerticalGap * 3,
    ),
  );
  const androidLandscapeHeaderHeight = Math.max(
    44,
    Math.min(
      landscapeLayoutHeight * 0.18,
      landscapeLayoutHeight
        - LANDSCAPE_CARD_MIN_HEIGHT
        - LANDSCAPE_CARD_LIST_BOTTOM_PADDING
        - androidLandscapeSearchBoxHeight
        - landscapeVerticalGap * 3,
    ),
  );
  const landscapeCardsTop = isAndroidLandscape
    ? Math.max(
        androidLandscapeHeaderHeight
          + androidLandscapeSearchBoxHeight
          + landscapeVerticalGap * 2,
        Math.min(
          landscapeLayoutHeight * 0.45,
          landscapeLayoutHeight
            - LANDSCAPE_CARD_MIN_HEIGHT
            - LANDSCAPE_CARD_LIST_BOTTOM_PADDING,
        ),
      )
    : Math.min(contentHeight * 0.45, Math.max(0, contentHeight - LANDSCAPE_CARD_MIN_HEIGHT - LANDSCAPE_CARD_LIST_BOTTOM_PADDING));
  const landscapeSearchTop = isAndroidLandscape
    ? androidLandscapeHeaderHeight
      + (landscapeCardsTop
        - androidLandscapeHeaderHeight
        - androidLandscapeSearchBoxHeight) / 2
    : 6
    + landscapeHeaderHeight
    + (landscapeCardsTop - 10 - landscapeHeaderHeight - searchBoxHeight) / 2;

  useEffect(() => {
    const loadSavedCards = async () => {
      try {
        const storedCards = await AsyncStorage.getItem(SAVED_CARDS_KEY);
        if (storedCards) {
          setSavedCards(JSON.parse(storedCards) as Scorecard[]);
        }
      } finally {
        setHasLoadedSavedCards(true);
      }
    };
    void loadSavedCards();
  }, []);

  useEffect(() => {
    if (!hasLoadedSavedCards) return;
    const scorecardParam = Array.isArray(savedScorecard) ? savedScorecard[0] : savedScorecard;
    if (!scorecardParam || scorecardParam === lastSavedScorecard.current) return;

    try {
      const scorecard = JSON.parse(scorecardParam) as Scorecard;
      lastSavedScorecard.current = scorecardParam;
      setSavedCards((currentCards) => {
        const existingCardIndex = currentCards.findIndex((card) => card.id === scorecard.id);

        if (existingCardIndex !== -1) {
          const nextCards = [...currentCards];
          // nextCards[existingCardIndex] = scorecard;
          nextCards[existingCardIndex] = {
            ...currentCards[existingCardIndex],
            ...scorecard,
          };
          void AsyncStorage.setItem(SAVED_CARDS_KEY, JSON.stringify(nextCards));
          return nextCards;
        }

        const nextCards = [scorecard, ...currentCards];
        void AsyncStorage.setItem(SAVED_CARDS_KEY, JSON.stringify(nextCards));
        return nextCards;
      });
    } catch {
      lastSavedScorecard.current = scorecardParam;
    }
  }, [hasLoadedSavedCards, savedScorecard]);

  const handleStartFight = () => {
    if (!hasLoadedSavedCards) return;

    if (hasReachedFreeScorecardLimit) {
      setScorecardLimitModalVisible(true);
      return;
    }

    setScorecardLimitModalVisible(false);
    router.push({
      pathname: '/createMatch',
    });
  };

  const openNewScorecard = () => {
    setScorecardLimitModalVisible(false);
    router.push({ pathname: '/createMatch' });
  };

  const handleWatchAd = async () => {
    if (isRewardedAdLoading) return;

    setIsRewardedAdLoading(true);

    try {
      await mobileAds().initialize();

      const rewardedAd = RewardedAd.createForAdRequest(adUnits.rewarded, {});
      let rewardEarned = false;
      const unsubscribers: (() => void)[] = [];

      const cleanup = () => {
        unsubscribers.forEach((unsubscribe) => unsubscribe());
        rewardedAdCleanupRef.current = null;
      };

      rewardedAdCleanupRef.current?.();
      rewardedAdCleanupRef.current = cleanup;

      unsubscribers.push(
        rewardedAd.addAdEventListener(RewardedAdEventType.LOADED, () => {
          void rewardedAd.show().catch((error) => {
            cleanup();
            setIsRewardedAdLoading(false);
            console.warn('Rewarded scorecard ad failed to show:', error);
            Alert.alert('Ad unavailable', 'The ad could not be shown. Please try again.');
          });
        }),
        rewardedAd.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
          rewardEarned = true;
        }),
        rewardedAd.addAdEventListener(AdEventType.CLOSED, () => {
          cleanup();
          setIsRewardedAdLoading(false);

          if (rewardEarned) {
            openNewScorecard();
          }
        }),
        rewardedAd.addAdEventListener(AdEventType.ERROR, (error) => {
          cleanup();
          setIsRewardedAdLoading(false);
          console.warn('Rewarded scorecard ad failed to load:', error);
          Alert.alert('Ad unavailable', 'An ad is not available right now. Please try again later.');
        }),
      );

      rewardedAd.load();
    } catch (error) {
      rewardedAdCleanupRef.current?.();
      setIsRewardedAdLoading(false);
      console.warn('Rewarded scorecard ad could not start:', error);
      Alert.alert('Ad unavailable', 'An ad is not available right now. Please try again later.');
    }
  };

  const handlePurchasePremium = async () => {
    const purchased = await purchasePremium();

    if (purchased) {
      Alert.alert('Premium unlocked', 'Thank you for supporting Boxing Score Companion!');
    } else {
      Alert.alert('Purchase unsuccessful', 'Premium could not be activated.');
    }
  };

  const handleOpenSettings = () => {
    setSettingsModalPage('menu');
    setSettingsModalVisible(true);
  };

  const handleSendFeedback = async () => {
    const message = feedbackMessage.trim();

    if (!message) {
      Alert.alert('Write a message', 'Please enter your feedback before sending.');
      return;
    }

    if (!FEEDBACK_ENDPOINT) {
      Alert.alert(
        'Feedback unavailable',
        'The secure feedback service has not been configured yet.',
      );
      return;
    }

    const deviceModel = Device.modelName ?? Device.modelId ?? 'Unknown device';
    const softwareVersion = `${Device.osName ?? Platform.OS} ${Device.osVersion ?? 'Unknown'}`;
    const emailMessage = `${message}\n\nDevice model: ${deviceModel}\nSoftware version: ${softwareVersion}`;

    setIsSendingFeedback(true);

    try {
      const response = await fetch(FEEDBACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: emailMessage,
          recipient: FEEDBACK_RECIPIENT,
          source: 'Boxing Score Companion',
          version: '0.1',
          deviceModel,
          softwareVersion,
        }),
      });

      if (!response.ok) {
        throw new Error(`Feedback request failed with status ${response.status}`);
      }

      setFeedbackMessage('');
      setSettingsModalPage('menu');
      Alert.alert('Feedback sent', 'Thank you for your feedback.');
    } catch (error) {
      console.warn('Feedback submission failed:', error);
      Alert.alert('Could not send feedback', 'Please check your connection and try again.');
    } finally {
      setIsSendingFeedback(false);
    }
  };

  const handleRestorePurchase = async () => {
    const restored = await restorePurchases();

    if (restored) {
      Alert.alert('Purchase restored', 'Premium has been restored.');
    } else {
      Alert.alert('Nothing to restore', 'No active Premium purchase was found.');
    }
  };
  const handleAbout = () => {
    setSettingsModalPage('about');
  };

  const handleSpecialThanks = () => {
    setSettingsModalPage('thanks');
  };

  const handleDeleteCard = (cardId: number) => {
    setScorecardLimitModalVisible(false);
    setSavedCards((currentCards) => {
      const nextCards = currentCards.filter((card) => card.id !== cardId);
      void AsyncStorage.setItem(SAVED_CARDS_KEY, JSON.stringify(nextCards));
      return nextCards;
    });
  };

  const filteredCards = useMemo(() => {
    const searchTerm = searchInput.trim().toLocaleLowerCase();
    if (!searchTerm) return savedCards;

    return savedCards.filter(
      (card) =>
        card.fighter1.toLocaleLowerCase().includes(searchTerm) ||
        card.fighter2.toLocaleLowerCase().includes(searchTerm),
    );
  }, [savedCards, searchInput]);

  return (
    <>
      <StatusBar style="dark" hidden={isAndroidLandscape} />
      <View style={[
        isLandscape ? styles.landscapeContainer : styles.container,
        !isLandscape && {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
        isLandscape && {
          paddingLeft: Math.max(insets.left, 8),
          paddingRight: Math.max(insets.right, 8),
        },
      ]}>
        {isLandscape ? (
          <View style={[styles.landscapeHeader, { height: isAndroidLandscape ? androidLandscapeHeaderHeight : landscapeHeaderHeight }]}>
            <View
              style={[
                styles.landscapeTitleBigContainer,
                isAndroidLandscape && { top: 0, height: androidLandscapeHeaderHeight },
              ]}
            >
              <View style={styles.landscapeTitleRight}>
                <Text style={styles.landscapeTitle}>Boxing</Text>
                <View style={styles.title2Container}><Text style={styles.landscapeTitle2}>Score</Text></View>
                <Text style={styles.landscapeTitle3}>Companion</Text>
              </View>
              <Image source={tIcon} style={styles.landscapeIcon} resizeMode="contain" />
              <Text style={styles.versionText}>v1.0</Text>
            </View>
            <View
              style={[
                styles.landscapeSearchBox,
                {
                  top: landscapeSearchTop,
                  height: isAndroidLandscape ? androidLandscapeSearchBoxHeight : searchBoxHeight,
                },
              ]}
            >
              <View style={styles.searchInputBox}>
                <Ionicons name="search" style={styles.searchIcon} />
                <TextInput
                  style={styles.searchInput}
                  placeholderTextColor="rgba(0, 0, 0, 0.5)"
                  placeholder="Search Scorecards"
                  value={searchInput}
                  onChangeText={setSearchInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  clearButtonMode="while-editing"
                />
              </View>
            </View>
            <View
              style={[
                styles.landscapeSettingsPositioner,
                {
                  top: landscapeSearchTop,
                  height: isAndroidLandscape ? androidLandscapeSearchBoxHeight : searchBoxHeight,
                  right: landscapeActionRight,
                },
              ]}
            >
              <Pressable
                style={({ pressed }) => [styles.settingsButton, pressed && styles.settingsButtonPressed]}
                onPress={handleOpenSettings}
                accessibilityRole="button"
                accessibilityLabel="Open settings"
              >
                <Ionicons name="settings-sharp" size={20} color="#fff" />
              </Pressable>
            </View>
            <Pressable
              style={[
                styles.landscapeButton,
                { right: landscapeActionRight },
                isAndroidLandscape && { top: 0 },
              ]}
              onPress={handleStartFight}
            >
              <FontAwesome6 name="plus" size={14} color="#fff" />
              <Text numberOfLines={1} style={styles.buttonText}>New Scorecard</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={[styles.titleBigContainer, { top: portraitTitleTop, height: portraitTitleHeight }]}>
              <View style={styles.titleRight}>
                <Image source={tIcon} style={styles.icon} resizeMode="contain" />
                <Text style={styles.title}>Boxing</Text>
                <View style={styles.title2Container}><Text style={styles.title2}>Score</Text></View>
                <Text style={styles.title3}>Companion</Text>
              </View>
              <Text style={styles.versionText}>v1.0</Text>

            </View>
            <View style={[styles.searchBox, {
              top: portraitSearchTop,
              height: searchBoxHeight,
            }]}>
              <View style={styles.searchInputBox}>
                <Ionicons name="search" style={styles.searchIcon} />
                <TextInput style={styles.searchInput} placeholderTextColor="rgba(0, 0, 0, 0.5)" placeholder="Search Scorecards" value={searchInput} onChangeText={setSearchInput} autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing" />
              </View>
            </View>
            <View style={[styles.settingsPositioner, {
              top: portraitSearchTop,
              height: searchBoxHeight,
            }]}>
              <Pressable
                style={({ pressed }) => [styles.settingsButton, pressed && styles.settingsButtonPressed]}
                onPress={handleOpenSettings}
                accessibilityRole="button"
                accessibilityLabel="Open settings"
              >
                <Ionicons name="settings-sharp" size={20} color="#fff" />
              </Pressable>
            </View>
          </>
        )}
        {isLandscape && 
          <ScrollView
            style={[styles.landscapeSavedCardContainer, {
              top: landscapeCardsTop,
              height: landscapeLayoutHeight - landscapeCardsTop,
              left: Math.max(insets.left, 8),
              right: Math.max(insets.right, 8),
            }]}
            contentContainerStyle={styles.landscapeSavedCardContent}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {filteredCards.map((card, index) => (
              <React.Fragment key={card.id}>
              <LandscapeSavedCard
                id={card.id}
                fighter1={card.fighter1}
                fighter2={card.fighter2}
                fighter1Score={card.fighter1Score}
                fighter2Score={card.fighter2Score}
                fighter1KD={card.fighter1KD}
                fighter2KD={card.fighter2KD}
                fighter1Pen={card.fighter1Pen}
                fighter2Pen={card.fighter2Pen}
                rounds={card.rounds}
                gender={card.gender}
                weight={card.weight}
                fightDate={card.fightDate}
                savedScores={card.savedScores}
                rating={card.rating}
                description={card.description}
                onDelete={handleDeleteCard}
              />
              {adsReady && !isPremium &&  filteredCards.length >= 5 && (index + 1) % 5 === 0 && (
                <LandscapeNativeAd />
              )}
              </React.Fragment>
            ))}
            {adsReady && !isPremium &&  filteredCards.length <= 4 && (
              <LandscapeNativeAd />
            )}
          </ScrollView>
        }
        {!isLandscape &&
          <BlueScrollView
            style={[styles.savedCardContainer, { top: portraitCardsTop, bottom: Math.max(90 * sy, insets.bottom + 56) }]}
            contentContainerStyle={styles.savedCardContent}
            showsVerticalScrollIndicator={true}
            bounces={false}
            alwaysBounceVertical={false}
          >
            {filteredCards.map((card, index) => (
              <React.Fragment key={card.id}>
              <SavedCard
                id={card.id}
                fighter1={card.fighter1}
                fighter2={card.fighter2}
                fighter1Score={card.fighter1Score}
                fighter2Score={card.fighter2Score}
                fighter1KD={card.fighter1KD}
                fighter2KD={card.fighter2KD}
                fighter1Pen={card.fighter1Pen}
                fighter2Pen={card.fighter2Pen}
                rounds={card.rounds}
                gender={card.gender}
                weight={card.weight}
                fightDate={card.fightDate}
                savedScores={card.savedScores}
                rating={card.rating}
                description={card.description}
                onDelete={handleDeleteCard}
              />
              {adsReady && !isPremium &&  filteredCards.length >= 5 && (index + 1) % 5 === 0 && (
                <PortraitNativeAd />
              )}
              </React.Fragment>
            ))}
            {adsReady && !isPremium &&  filteredCards.length <= 4 && (
              <PortraitNativeAd />
            )}
          </BlueScrollView>
        }

        {!isLandscape && (
          <Pressable style={[styles.button, { bottom: Math.max(34 * sy, insets.bottom), minHeight: 44 }]} onPress={handleStartFight}>
            <FontAwesome6 name="plus" size={18} color="#fff" />
            <Text style={styles.buttonText}>New Scorecard</Text>
          </Pressable>
        )}

      </View>
      <Modal
        animationType="fade"
        transparent
        visible={settingsModalVisible}
        supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
        onRequestClose={() => {
          if (isSendingFeedback) return;
          if (settingsModalPage === 'feedback') {
            setSettingsModalPage('menu');
          } else {
            setSettingsModalVisible(false);
          }
        }}
      >
        <KeyboardAvoidingView
          style={styles.limitModalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <StableCenteredModalFrame key={`${settingsModalPage}-${contentWidth}-${contentHeight}`}>
            <View
              style={[
                isLandscape ? styles.landscapeLimitModalCard : styles.limitModalCard,
                isLandscape && styles.landscapeSettingsCardOffset,
                isScrollableSettingsPage && { maxHeight: Math.max(0, contentHeight - 48) },
              ]}
            >
              {settingsModalPage === 'menu' ? (
                <>
                  <View style={[styles.settingsModalHeaderRow, !isLandscape && { marginBottom: 20 }]}>
                    <ModalCloseButton
                      contentSpacer={false}
                      accessibilityLabel="Close settings"
                      style={styles.settingsHeaderCloseButton}
                      onPress={() => {
                        setSettingsModalVisible(false);
                        setSettingsModalPage('menu');
                      }}
                    />
                    <Text
                      style={[
                        styles.limitModalTitle,
                        styles.settingsModalHeaderTitle,
                        isLandscape && { transform: [{ translateY: -8 }] },
                      ]}
                    >
                      Settings
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.settingsModalActions,
                      isLandscape && styles.landscapeSettingsModalActions,
                      isLandscape && { transform: [{ translateY: -8 }] },
                    ]}
                  >
                    <View style={[styles.settingsModalColumns, isLandscape && styles.landscapeSettingsColumns]}>
                    <View style={[styles.settingsModalActions, isLandscape && styles.landscapeSettingsColumn]}>
                    <Pressable
                      style={[styles.limitModalButton, styles.limitPremiumButton, isLandscape && styles.landscapeSettingsButton, isPremium && styles.premiumActiveButton]}
                      onPress={isPremium ? undefined : handlePurchasePremium}
                      disabled={isPremium}
                    >
                      <Ionicons name="star" size={19} color="#fff" style={styles.settingsButtonIcon} />
                      <Text style={styles.limitPrimaryButtonText}>{isPremium ? 'Premium Active!' : 'Purchase Premium: $2.99'}</Text>
                    </Pressable>
                    <View style={styles.premiumChecklist}>
                      <View style={styles.premiumChecklistItem}>
                        <Ionicons name="checkmark-circle" size={18} color="#D99B28" />
                        <Text style={styles.premiumChecklistText}>Remove ads</Text>
                      </View>
                      <View style={styles.premiumChecklistItem}>
                        <Ionicons name="checkmark-circle" size={18} color="#D99B28" />
                        <Text style={styles.premiumChecklistText}>Unlimited saved scorecards</Text>
                      </View>
                      <View style={styles.premiumChecklistItem}>
                        <Ionicons name="checkmark-circle" size={18} color="#D99B28" />
                        <Text style={styles.premiumChecklistText}>Access to ALL future premium features</Text>
                      </View>
                    </View>
                    </View>
                    <View style={[styles.settingsModalActions, isLandscape && styles.landscapeSettingsColumn]}>
                    <Pressable
                      style={[styles.limitModalButton, styles.settingsOptionButton, isLandscape && styles.landscapeSettingsButton]}
                      onPress={handleRestorePurchase}
                    >
                      <Ionicons name="refresh-outline" size={19} color="#fff" style={styles.settingsButtonIcon} />
                      <Text style={styles.settingsOptionButtonText}>Restore Purchase</Text>
                    </Pressable>
                    {/* {__DEV__ && (
                      <Pressable
                        accessibilityRole="button"
                        style={[styles.limitModalButton, styles.settingsOptionButton, isLandscape && styles.landscapeSettingsButton]}
                        onPress={removePremiumForTesting}
                      >
                        <Ionicons name="flask-outline" size={19} color="#fff" style={styles.settingsButtonIcon} />
                        <Text style={styles.settingsOptionButtonText}>Remove Premium (Test)</Text>
                      </Pressable>
                    )} */}
                    <Pressable
                      style={[styles.limitModalButton, styles.settingsOptionButton, isLandscape && styles.landscapeSettingsButton]}
                      onPress={() => setSettingsModalPage('feedback')}
                    >
                      <Ionicons name="chatbox-ellipses-outline" size={19} color="#fff" style={styles.settingsButtonIcon} />
                      <Text style={styles.settingsOptionButtonText}>Send Feedback</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.limitModalButton, styles.settingsOptionButton, isLandscape && styles.landscapeSettingsButton]}
                      onPress={handleAbout}
                    >
                      <Ionicons name="information-circle-outline" size={19} color="#fff" style={styles.settingsButtonIcon} />
                      <Text style={styles.settingsOptionButtonText}>About</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.limitModalButton, styles.settingsOptionButton, isLandscape && styles.landscapeSettingsButton]}
                      onPress={handleSpecialThanks}
                    >
                      <Ionicons name="heart-outline" size={19} color="#fff" style={styles.settingsButtonIcon} />
                      <Text style={styles.settingsOptionButtonText}>Special Thanks</Text>
                    </Pressable>
                    </View>
                    </View>
                    <Pressable
                      style={[styles.limitModalButton, styles.settingsCloseButton, isLandscape && styles.landscapeSettingsButton, isLandscape && styles.landscapeSettingsCloseButton]}
                      onPress={() => setSettingsModalVisible(false)}
                    >
                      <Ionicons name="close" size={21} color="#fff" />
                      <Text style={styles.limitPrimaryButtonText}>Close</Text>
                    </Pressable>
                  </View>
                  {settingsModalVisible && adsReady && !isPremium &&  (
                    <CollapsibleBannerAd
                      containerStyle={[
                        styles.settingsAdPositioner,
                        isLandscape && { marginTop: 14, transform: [{ translateY: -8 }] },
                      ]}
                      failureMessage="Settings banner ad failed:"
                    />
                  )}
                </>
              ) : settingsModalPage === 'feedback' ?(
                <>
                  <View style={[styles.settingsModalHeaderRow, !isLandscape && { marginBottom: 20 }]}>
                    <ModalCloseButton
                      contentSpacer={false}
                      accessibilityLabel="Close settings"
                      style={styles.settingsHeaderCloseButton}
                      disabled={isSendingFeedback}
                      onPress={() => {
                        if (isSendingFeedback) return;
                        setSettingsModalVisible(false);
                        setSettingsModalPage('menu');
                      }}
                    />
                    <Text style={[styles.limitModalTitle, styles.settingsModalHeaderTitle]}>Send Feedback</Text>
                  </View>
                  <Text style={styles.feedbackInstructions}>
                    Write a message below. It will be sent directly to {FEEDBACK_RECIPIENT}.
                  </Text>
                  <BlueTextInput
                    style={styles.feedbackInput}
                    value={feedbackMessage}
                    onChangeText={setFeedbackMessage}
                    placeholder="How can we improve Boxing Score Companion?"
                    placeholderTextColor="#7B8992"
                    multiline
                    maxLength={2000}
                    editable={!isSendingFeedback}
                    textAlignVertical="top"
                    accessibilityLabel="Feedback message"
                  />
                  <Text style={styles.feedbackCharacterCount}>{feedbackMessage.length}/2000</Text>
                  <View style={styles.feedbackActions}>
                    <Pressable
                      style={[styles.limitModalButton, styles.limitBackButton, styles.settingsSubpageActionButton]}
                      onPress={() => setSettingsModalPage('menu')}
                      disabled={isSendingFeedback}
                    >
                      <Ionicons name="chevron-back" size={18} color="#307FB6" />
                      <Text style={styles.limitBackButtonText}>Back</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.limitModalButton, styles.feedbackSendButton, styles.settingsSubpageActionButton]}
                      onPress={() => void handleSendFeedback()}
                      disabled={isSendingFeedback}
                    >
                      {isSendingFeedback ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Ionicons name="send" size={18} color="#fff" />
                      )}
                      <Text style={styles.limitPrimaryButtonText}>
                        {isSendingFeedback ? 'Sending…' : 'Send'}
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : settingsModalPage === 'about' ? (
                <>
                  <View style={[styles.settingsModalHeaderRow, !isLandscape && { marginBottom: 20 }]}>
                    <ModalCloseButton
                      contentSpacer={false}
                      accessibilityLabel="Close settings"
                      style={styles.settingsHeaderCloseButton}
                      onPress={() => {
                        setSettingsModalVisible(false);
                        setSettingsModalPage('menu');
                      }}
                    />
                    <Text style={[styles.limitModalTitle, styles.settingsModalHeaderTitle]}>About</Text>
                  </View>

                  <BlueScrollView
                    style={[styles.settingsPageContent, styles.settingsPageScrollGutter]}
                    contentContainerStyle={[styles.settingsPageContentContainer, styles.settingsPageScrollGutterContainer]}
                  >
                    <View style={styles.aboutBrand}>
                      <Image source={tIcon} style={styles.aboutBrandIcon} resizeMode="contain" />
                      <View>
                        <Text style={styles.title}>Boxing</Text>
                        <View style={styles.title2Container}><Text style={styles.title2}>Score</Text></View>
                        <Text style={styles.title3}>Companion</Text>
                      </View>
                    </View>

                    <Text style={styles.aboutAppName}>Boxing Score Companion</Text>
                    <Text style={styles.aboutVersion}>Version 0.1</Text>

                    <Text style={styles.aboutText}>
                      Boxing Score Companion is built for boxing fans who want a better way to score,
                      save, review, and share fights.
                    </Text>

                    <Text style={styles.aboutText}>
                      Score rounds using Quick Scoring or Full Scoring, track knockdowns and point
                      deductions, save complete scorecards, and export or share your results.
                    </Text>

                    <Text style={styles.aboutText}>
                      Owned and developed by Consonant Software, a Gaddico company.
                    </Text>

                    {ABOUT_SOCIAL_ACCOUNTS.map((account) => (
                      <View key={account.label} style={styles.aboutSocialGroup}>
                        <Text style={styles.aboutSocialHeading}>{account.label}</Text>
                        {SOCIAL_PLATFORMS.map((social) => (
                          <Pressable
                            key={social.key}
                            style={({ pressed }) => [styles.aboutSocialLink, pressed && styles.aboutSocialLinkPressed]}
                            onPress={() => void openSocialProfile(`${social.baseUrl}${account[social.key]}`)}
                            accessibilityRole="link"
                            accessibilityLabel={`${account.label} on ${social.label}: @${account[social.key]}`}
                          >
                            {social.key === 'twitter' ? (
                              <FontAwesome6 name="x-twitter" size={18} color="#307FB6" />
                            ) : (
                              <Ionicons name={social.icon} size={18} color="#307FB6" />
                            )}
                            <Text style={styles.aboutSocialLinkText}>{social.label}: @{account[social.key]}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ))}
                    {settingsModalVisible && adsReady && !isPremium && (
                      <CollapsibleBannerAd
                        containerStyle={styles.settingsAdPositioner}
                        failureMessage="About banner ad failed:"
                      />
                    )}
                  </BlueScrollView>

                  <Pressable
                    style={[styles.limitModalButton, styles.limitBackButton, styles.settingsSubpageActionButton, styles.aboutBackButton]}
                    onPress={() => setSettingsModalPage('menu')}
                  >
                    <Ionicons name="chevron-back" size={18} color="#fff" />
                    <Text style={styles.limitPrimaryButtonText}>Back</Text>
                  </Pressable>
                </>
              ) : settingsModalPage === 'thanks' ? (
                <>
                  <View style={[styles.settingsModalHeaderRow, !isLandscape && { marginBottom: 20 }]}>
                    <ModalCloseButton
                      contentSpacer={false}
                      accessibilityLabel="Close settings"
                      style={styles.settingsHeaderCloseButton}
                      onPress={() => {
                        setSettingsModalVisible(false);
                        setSettingsModalPage('menu');
                      }}
                    />
                    <Text style={[styles.limitModalTitle, styles.settingsModalHeaderTitle]}>Special Thanks</Text>
                  </View>
                  <Text style={styles.limitModalText}>
                    Thank you to everyone who helped make Boxing Score Companion possible.
                  </Text>
                  <BlueScrollView
                    style={[styles.settingsPageContent, styles.settingsPageScrollGutter]}
                    contentContainerStyle={[styles.settingsPageContentContainer, styles.settingsPageScrollGutterContainer]}
                  >
                    {SPECIAL_THANKS.map((person) => (
                      <View key={person.name} style={styles.thanksPerson}>
                        <Text style={styles.thanksPersonName}>{person.name}</Text>
                        {THANKS_SOCIAL_PLATFORMS.map((social) => {
                          const handle = person[social.key];
                          if (!handle) return null;

                          return (
                            <Pressable
                              key={social.key}
                              style={({ pressed }) => [styles.aboutSocialLink, pressed && styles.aboutSocialLinkPressed]}
                              onPress={() => void openSocialProfile(`${social.baseUrl}${handle}`)}
                              accessibilityRole="link"
                              accessibilityLabel={`${person.name} on ${social.label}: @${handle}`}
                            >
                              {social.key === 'twitter' ? (
                                <FontAwesome6 name="x-twitter" size={18} color="#307FB6" />
                              ) : (
                                <Ionicons name={social.icon} size={18} color="#307FB6" />
                              )}
                              <Text style={styles.aboutSocialLinkText}>{social.label}: @{handle}</Text>
                            </Pressable>
                          );
                        })}
                        {person.facebook && (
                          <Pressable
                            style={({ pressed }) => [styles.aboutSocialLink, pressed && styles.aboutSocialLinkPressed]}
                            onPress={() => void openSocialProfile(person.facebook!.url)}
                            accessibilityRole="link"
                            accessibilityLabel={`${person.name} on Facebook: ${person.facebook.page}`}
                          >
                            <Ionicons name="logo-facebook" size={18} color="#307FB6" />
                            <Text style={styles.aboutSocialLinkText}>Facebook: {person.facebook.page}</Text>
                          </Pressable>
                        )}
                        {person.spotify && (
                          <Pressable
                            style={({ pressed }) => [styles.aboutSocialLink, pressed && styles.aboutSocialLinkPressed]}
                            onPress={() => void openSocialProfile(person.spotify!.url)}
                            accessibilityRole="link"
                            accessibilityLabel={`${person.name} on Spotify as ${person.spotify.artist}`}
                          >
                            <FontAwesome6 name="spotify" size={18} color="#307FB6" />
                            <Text style={styles.aboutSocialLinkText}>Spotify: {person.spotify.artist}</Text>
                          </Pressable>
                        )}
                      </View>
                    ))}
                    {adsReady && !isPremium && (
                      <CollapsibleBannerAd
                        containerStyle={styles.settingsAdPositioner}
                        failureMessage="Special Thanks banner ad failed:"
                      />
                    )}
                  </BlueScrollView>
                  <Pressable
                    style={[styles.limitModalButton, styles.limitBackButton, styles.settingsSubpageActionButton, styles.aboutBackButton]}
                    onPress={() => setSettingsModalPage('menu')}
                  >
                    <Ionicons name="chevron-back" size={18} color="#fff" />
                    <Text style={styles.limitPrimaryButtonText}>Back</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          </StableCenteredModalFrame>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        animationType="fade"
        transparent
        visible={scorecardLimitModalVisible && hasReachedFreeScorecardLimit}
        supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
        onRequestClose={() => {
          if (!isRewardedAdLoading) setScorecardLimitModalVisible(false);
        }}
      >
        <View style={styles.limitModalOverlay}>
          <StableCenteredModalFrame>
            <View style={styles.limitModalCard}>
              <ModalTitleHeader
                title="Free scorecard limit reached"
                titleStyle={styles.limitModalTitle}
                accessibilityLabel="Close scorecard limit dialog"
                disabled={isRewardedAdLoading}
                isLandscape={isLandscape}
                onClose={() => setScorecardLimitModalVisible(false)}
              />
              <Text style={styles.limitModalText}>
                You’ve reached the limit of 25 free saved scorecards. {'\n'}{'\n'} 
                Delete a saved card, purchase Premium, or watch an ad to create another scorecard.
              </Text>
              <View style={styles.limitModalActions}>
                <Pressable
                  style={[styles.limitModalButton, styles.limitPremiumButton]}
                  onPress={handlePurchasePremium}
                  disabled={isRewardedAdLoading}
                >
                  <Ionicons name="star-outline" size={18} color="#fff" />
                  <Text style={styles.limitPrimaryButtonText}>Purchase Premium: $2.99</Text>
                </Pressable>
                <Text style={styles.limitModalSubText}>
                Premium removes ads, unlocks unlimited saved cards, and includes all future premium features!
              </Text>
                <View style={styles.limitSecondaryActions}>
                  <Pressable
                    style={[styles.limitModalButton, styles.limitRowButton, styles.limitBackButton]}
                    onPress={() => setScorecardLimitModalVisible(false)}
                    disabled={isRewardedAdLoading}
                  >
                    <Ionicons name="chevron-back" size={18} color="#307FB6" />
                    <Text style={styles.limitBackButtonText}>Back</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.limitModalButton, styles.limitRowButton, styles.limitWatchAdButton]}
                    onPress={() => void handleWatchAd()}
                    disabled={isRewardedAdLoading}
                  >
                    {isRewardedAdLoading ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Ionicons name="play-circle-outline" size={19} color="#fff" />
                    )}
                    <Text style={styles.limitPrimaryButtonText}>
                      {isRewardedAdLoading ? 'Loading Ad…' : 'Watch an Ad'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </StableCenteredModalFrame>
        </View>
      </Modal>
      </>
    // </LinearGradient>
  );
}

const styles = StyleSheet.create({
  settingsPageContent: {
    flexGrow: 0,
    flexShrink: 1,
    marginBottom: 14,
    width: '100%',
  },
  settingsPageContentContainer: {
    paddingBottom: 4,
  },
  settingsPageScrollGutter: {
    marginRight: -14,
    width: 'auto',
  },
  settingsPageScrollGutterContainer: {
    paddingRight: 14,
  },
  thanksPerson: {
    borderBottomColor: '#E1EAF0',
    borderBottomWidth: 1,
    gap: 6,
    marginBottom: 12,
    paddingBottom: 12,
  },
  thanksPersonName: {
    color: '#333A3F',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  aboutSocialGroup: {
    gap: 6,
    marginBottom: 12,
  },
  aboutSocialHeading: {
    color: '#333A3F',
    fontSize: 14,
    fontWeight: '700',
  },
  aboutSocialLink: {
    alignItems: 'center',
    backgroundColor: '#F7FAFC',
    borderColor: '#B6C6D1',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  aboutSocialLinkPressed: {
    backgroundColor: '#E1EAF0',
  },
  aboutSocialLinkText: {
    color: '#307FB6',
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  aboutBrand: {
    alignItems: 'center',
    backgroundColor: '#307FB6',
    borderRadius: 15,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  aboutBrandIcon: {
    width: 70,
    height: 70,
  },

  aboutAppName: {
    color: '#307FB6',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  aboutVersion: {
    color: '#6E7C85',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 18,
  },

  aboutText: {
    color: '#333A3F',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
    textAlign: 'center',
  },
  limitModalOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  limitModalCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    elevation: 6,
    maxWidth: 360,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    width: '100%',
  },
  landscapeLimitModalCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    elevation: 6,
    maxWidth: 680,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    width: '100%',
  },
  landscapeSettingsCardOffset: {
    transform: [{ translateY: -12 }],
  },
  limitModalTitle: {
    color: '#333A3F',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
    paddingHorizontal: 24,
    textAlign: 'center',
  },
  landscapeSettingsMenuTitle: {
    marginBottom: 18,
  },
  limitModalText: {
    color: '#333A3F',
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 20,
    textAlign: 'center',
  },
  settingsModalHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 10,
    marginHorizontal: -20,
    marginTop: 0,
    minHeight: 32,
    position: 'relative',
  },
  settingsHeaderCloseButton: {
    top: -16,
  },
  settingsModalHeaderTitle: {
    marginBottom: 0,
  },
  limitModalSubText: {
    color: '#333A3F',
    fontSize: 10,
    lineHeight: 21,
    marginBottom: 20,
    textAlign: 'center',
  },
  limitModalActions: {
    gap: 10,
  },
  limitSecondaryActions: {
    flexDirection: 'row',
    gap: 10,
  },
  limitModalButton: {
    ...BUTTON_SHADOW,
    alignItems: 'center',
    borderRadius: 10,
    flexDirection: 'row',
    gap: 7,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  limitBackButton: {
    backgroundColor: '#fff',
    borderColor: '#B6C6D1',
    borderWidth: 1,
  },
  aboutBackButton: {
    backgroundColor: '#D32F2F',
    borderColor: '#D32F2F',
  },
  limitRowButton: {
    flex: 1,
    minWidth: 0,
  },
  limitWatchAdButton: {
    backgroundColor: '#307FB6',
  },
  limitPremiumButton: {
    backgroundColor: '#D99B28',
  },
  premiumActiveButton: {
    boxShadow: 'none',
    elevation: 0,
    shadowOpacity: 0,
  },
  limitBackButtonText: {
    color: '#307FB6',
    fontWeight: '700',
  },
  limitPrimaryButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  settingsModalActions: {
    gap: 10,
  },
  settingsModalColumns: {
    gap: 10,
  },
  landscapeSettingsModalActions: {
    gap: 12,
  },
  landscapeSettingsColumns: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 20,
  },
  landscapeSettingsColumn: {
    flex: 1,
    minWidth: 0,
  },
  landscapeSettingsCloseButton: {
    alignSelf: 'center',
    marginTop: 10,
  },
  landscapeSettingsButton: {
    minHeight: 36,
  },
  settingsSubpageActionButton: {
    alignSelf: 'center',
    minWidth: 0,
    width: '40%',
    maxWidth: 240,
  },
  settingsOptionButton: {
    backgroundColor: '#307FB6',
  },
  settingsOptionButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  settingsButtonIcon: {
    left: 16,
    position: 'absolute',
  },
  premiumChecklist: {
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  premiumChecklistItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  premiumChecklistText: {
    color: '#333A3F',
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  settingsCloseButton: {
    alignSelf: 'center',
    backgroundColor: '#D32F2F',
    marginTop: 14,
    minWidth: 0,
    width: '40%',
    maxWidth: 240,
  },
  settingsAdPositioner: {
    alignItems: 'center',
    marginTop: 18,
    width: '100%',
  },
  feedbackInstructions: {
    color: '#333A3F',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
    textAlign: 'center',
  },
  feedbackInput: {
    backgroundColor: '#F7FAFC',
    borderColor: '#B6C6D1',
    borderRadius: 10,
    borderWidth: 1,
    color: '#333A3F',
    fontSize: 15,
    height: 160,
    lineHeight: 21,
    padding: 12,
    width: '100%',
  },
  feedbackCharacterCount: {
    color: '#6E7C85',
    fontSize: 11,
    marginBottom: 14,
    marginTop: 5,
    textAlign: 'right',
  },
  feedbackActions: {
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  feedbackSendButton: {
    backgroundColor: '#307FB6',
  },
  neonPageBorder: {
    flex: 1,
    padding: 4,
    paddingVertical: 5,
  },
  button: {
    ...BUTTON_SHADOW,
    backgroundColor: '#307Fb6',
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: '5%',
    paddingVertical: '3%',
    borderRadius: 12,
    marginTop: 50,
    bottom: '4%',
    position: 'absolute',
    borderWidth: 0,
    justifyContent: 'center',
    alignItems: 'center'
  },
  container: {
    flex: 1,
    backgroundColor: '#f1f5f8',
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  icon: {
    position: 'absolute',
    right: '95%',
    top: '13%',
    width: 86,
    height: '77%',
  },

  savedCardContainer: {
    position: 'absolute',
    top: '26.25%',
    bottom: 90,
    width: '100%',
    // borderRadius: 25,
    backgroundColor: '#f1f5f8',
    overflow: 'hidden',
  },
  savedCardContent: {
    alignItems: 'center',
    gap: 0
  },
  search: {
    color: "#fff",
    fontWeight: 700,
    left: -5
  },
  searchBox: {
    position: 'absolute',
    width: '45%',
    left: '5.5%',
    justifyContent: 'center',
  },
  settingsPositioner: {
    position: 'absolute',
    right: '5.5%',
    justifyContent: 'center',
  },
  settingsButton: {
    ...SMALL_BUTTON_SHADOW,
    alignItems: 'center',
    backgroundColor: '#307FB6',
    borderRadius: 12,
    height: 35,
    justifyContent: 'center',
    width: 44,
  },
  settingsButtonPressed: {
    opacity: 0.82,
  },
  searchIcon: {
    color: "#000",
    top: 0,
    marginRight: 5
  },
  searchInput: {
    width: '100%',
    height: 20,
    color: 'black'
  },
  searchInputBox: {
    flexDirection: 'row',
    backgroundColor: '#E1EAF0',
    borderWidth: 1,
    borderColor: '#B6C6D1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 35,
    marginLeft: -3,
    alignItems: 'center',
  },
  swipeContainer: {
    flexDirection: 'row',
    width: '25%'
  },
  title: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'left',
    marginBottom: '1.5%',
    marginLeft: 5,
  },
  title2: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'left',
  },
  title2Container: {
    backgroundColor: '#D32F2F',
    width: '100%',
    paddingHorizontal: 0,
    shadowColor: 'transparent',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
    opacity: 1,
    borderWidth: 0,
    paddingLeft: 5,
    marginLeft: 0,
  },
  title3: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'left',
    marginLeft: 5,
  },
  titleBigContainer: {
    position: 'absolute',
    top: '6%',
    left: '5%',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    boxShadow: '2px 4px 6px rgba(0, 0, 0, 0.1)',
    width: '90%',
    borderRadius: 15,
    backgroundColor: '#307Fb6',
    height: '13%',
    paddingVertical: 0,
  },
  titleRight: {
    height: '100%',
    justifyContent: 'center',
  },
  versionText: {
    position: 'absolute',
    right: 15,
    bottom: 15,
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
  },

  //Landscape styles

  landscapeButton: {
    ...BUTTON_SHADOW,
    backgroundColor: '#307Fb6',
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 14,
    minHeight: 44,
    position: 'absolute',
    top: '10%',
    right: '1.25%',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
  },
  landscapeContainer: {
    flex: 1,
    backgroundColor: '#f1f5f8',
    // borderRadius: 40,
    padding: 8,
    gap: 8,
  },
  landscapeIcon: {
    width: 50,
    height: 50,
    marginLeft: -5,
    alignSelf: 'center',
  },
  landscapeSavedCardContainer: {
    position: 'absolute',
    top: '45%',
    bottom: 0,
    height: '55%',
    backgroundColor: '#f1f5f8',
    overflow: 'hidden',
    elevation: 0,
    zIndex: 1,

  },
  landscapeSavedCardContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: 0,
    gap: 13,
    paddingRight: 12,
    paddingBottom: LANDSCAPE_CARD_LIST_BOTTOM_PADDING,
  },
  landscapeSearchBox: {
    position: 'absolute',
    left: '.25%',
    width: '33%',
    justifyContent: 'center',
    zIndex: 11,
  },
  landscapeSettingsPositioner: {
    position: 'absolute',
    right: '1.25%',
    justifyContent: 'center',
    zIndex: 11,
  },
  landscapeHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 10,
  },
  landscapeTitleBigContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    borderRadius: 15,
    position: 'absolute',
    top: 10,
    left: -2,
    
    backgroundColor: '#307Fb6',
    width: '33.5%',
    // aspectRatio: 5.2,
    height: '100%'
  },
  landscapeTitle: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 3,
    marginLeft: 5,
  },
  landscapeTitle2: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  landscapeTitle3: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 0,
    marginLeft: 5,
  },
  landscapeTitleRight: {
    height: '100%',
    justifyContent: 'center'
  },
  
  landscapeButtonText: {},
  landscapeSearch: {},
  
  landscapeTitleContainer: {},
});
