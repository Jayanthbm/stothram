// src/screens/ReaderScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  FlatList,
  Keyboard,
  LayoutAnimation,
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import useScrollToTop from '../utils/useScrollToTop';
import useContent from '../utils/useContent';
import ContentStatus from '../components/ContentStatus';
import AppBar from '../components/AppBar';
import BottomSheetModal from '../components/BottomSheetModal';
import IconList from '../components/IconList';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import NoDataCard from '../components/NoDataCard';
import MaterialSlider from '../components/MaterialSlider';
import ScrolltoTopIcon from '../components/ScrolltoTopIcon';
import ReaderParagraph from '../components/ReaderParagraph';
import ReaderSubheading from '../components/ReaderSubheading';
import ReaderAudioButton from '../components/ReaderAudioButton';
import SearchBar from '../components/SearchBar';
import MyText from '../components/MyText';

import {
  getAvailableLanguages,
  getAvailableMeaningLanguages,
  getFontForLanguage,
} from '../utils/readerUtils';
import { buildSearchIndex, searchIndex } from '../utils/readerSearch';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { stopAudioTrack } from '../services/audioService';
import { CACHED_DATA_KEYS, SCREEN_NAMES } from '../utils/constants';

import { useTheme, useReaderFont } from '../contexts/themeContext';

const LANGUAGE_MAPPER = { kn: 'Kannada', en: 'English' };
// Card marginTop + padding before the line content.
const CARD_TOP_INSET = 24;
const SEARCH_DEBOUNCE_MS = 150;

const ReaderScreen = ({ route }) => {
  const { item, type } = route.params;
  const navigation = useNavigation();
  const { theme, toggleTheme, showDarkSwitch } = useTheme();

  const { font, previewFont, updateFont } = useReaderFont();
  const state = useContent(item.title, item.dataUrl, SCREEN_NAMES.READER);
  const readerData = state.data;
  const displayTitle = readerData?.title || item.displayTitle || item.title;
  const languages = useMemo(
    () => getAvailableLanguages(readerData?.supportedLanguages),
    [readerData],
  );
  const [selectedLanguage, setCurrentLanguage] = useState(null);
  const currentLanguage = languages.includes(selectedLanguage)
    ? selectedLanguage
    : readerData?.defaultLanguage || 'kn';
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const { listRef, visible, handleScroll, scrollToTop, animation } =
    useScrollToTop();

  const [showMeanings, setShowMeanings] = useState(false);
  const [meaningLanguage, setMeaningLanguage] = useState(null);
  const [showMeaningLanguageModal, setShowMeaningLanguageModal] =
    useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const blockLayoutsRef = useRef({});
  const lineLayoutsRef = useRef({});
  const activeMatchRef = useRef(null);
  const scrollTimerRef = useRef(null);

  // Load saved meaning language on mount
  useEffect(() => {
    const loadSavedMeaningLang = async () => {
      try {
        const savedLang = await AsyncStorage.getItem(
          CACHED_DATA_KEYS.MEANING_LANGUAGE,
        );
        if (savedLang) {
          setMeaningLanguage(savedLang);
        }
      } catch (err) {
        console.error('Error loading saved meaning language:', err);
      }
    };
    loadSavedMeaningLang();
  }, []);

  const handleSelectMeaningLanguage = async lang => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMeaningLanguage(lang);
    setShowMeaningLanguageModal(false);
    try {
      await AsyncStorage.setItem(CACHED_DATA_KEYS.MEANING_LANGUAGE, lang);
    } catch (err) {
      console.error('Error saving meaning language:', err);
    }
  };

  const meaningLanguages = useMemo(
    () => getAvailableMeaningLanguages(readerData),
    [readerData],
  );

  const hasMeanings = meaningLanguages.length > 0;

  // 🔹 Search index for the currently displayed text
  const searchContentIndex = useMemo(
    () => buildSearchIndex(readerData?.content, currentLanguage),
    [readerData?.content, currentLanguage],
  );

  useEffect(() => {
    blockLayoutsRef.current = {};
    lineLayoutsRef.current = {};
  }, [readerData?.content, currentLanguage]);

  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedQuery(searchValue),
      SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [searchValue]);

  const matches = useMemo(
    () => searchIndex(searchContentIndex, debouncedQuery),
    [searchContentIndex, debouncedQuery],
  );

  useEffect(() => {
    setActiveMatchIndex(0);
  }, [debouncedQuery, searchContentIndex]);

  const safeActiveMatchIndex = matches.length
    ? Math.min(activeMatchIndex, matches.length - 1)
    : 0;
  const activeMatch = matches[safeActiveMatchIndex] || null;

  useEffect(() => {
    activeMatchRef.current = activeMatch;
  }, [activeMatch]);

  useEffect(
    () => () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    },
    [],
  );

  const scrollToMatchByOffset = useCallback(match => {
    const list = listRef.current;
    if (!list || !match) return false;
    const blockY = blockLayoutsRef.current[match.blockIndex];
    if (blockY == null) return false;
    const lineY =
      lineLayoutsRef.current[`${match.blockIndex}:${match.lineIndex}`];
    const offset = Math.max(
      0,
      blockY + (lineY != null ? CARD_TOP_INSET + lineY : 0) - 140,
    );
    list.scrollToOffset({ offset, animated: true });
    return true;
  }, [listRef]);

  const scrollToMatch = useCallback(
    match => {
      if (!match) return;
      if (scrollToMatchByOffset(match)) return;
      listRef.current?.scrollToIndex({
        index: match.blockIndex,
        animated: true,
        viewPosition: 0.15,
      });
    },
    [scrollToMatchByOffset, listRef],
  );

  const onScrollToIndexFailed = useCallback(
    info => {
      const list = listRef.current;
      if (!list) return;
      list.scrollToOffset({
        offset: info.averageItemLength * info.index,
        animated: false,
      });
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => {
        const match = activeMatchRef.current;
        if (
          match &&
          match.blockIndex === info.index &&
          scrollToMatchByOffset(match)
        ) {
          return;
        }
        listRef.current?.scrollToIndex({
          index: info.index,
          animated: true,
          viewPosition: 0.15,
        });
      }, 180);
    },
    [scrollToMatchByOffset, listRef],
  );

  // Jump to the active match when the query or active match changes
  useEffect(() => {
    if (!searchOpen || !debouncedQuery || !activeMatch) return;
    const timer = setTimeout(() => scrollToMatch(activeMatch), 60);
    return () => clearTimeout(timer);
  }, [searchOpen, debouncedQuery, activeMatch, scrollToMatch]);

  const highlightByBlock = useMemo(() => {
    const map = new Map();
    if (!debouncedQuery) return map;
    matches.forEach(match => {
      let entry = map.get(match.blockIndex);
      if (!entry) {
        entry = { lines: [], activeLine: -1 };
        map.set(match.blockIndex, entry);
      }
      entry.lines.push(match.lineIndex);
    });
    if (activeMatch) {
      const entry = map.get(activeMatch.blockIndex);
      if (entry) entry.activeLine = activeMatch.lineIndex;
    }
    return map;
  }, [matches, activeMatch, debouncedQuery]);

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearchOpen(false);
    setSearchValue('');
    setDebouncedQuery('');
    setActiveMatchIndex(0);
  }, []);

  const jumpMatch = useCallback(
    delta => {
      if (!matches.length) return;
      Keyboard.dismiss();
      setActiveMatchIndex(prev => {
        const current = Math.min(prev, matches.length - 1);
        return (current + delta + matches.length) % matches.length;
      });
    },
    [matches.length],
  );

  const handleLineLayout = useCallback((blockIndex, lineIndex, y) => {
    lineLayoutsRef.current[`${blockIndex}:${lineIndex}`] = y;
  }, []);

  // 🔹 Right AppBar icons (hide theme toggle if all feature icons are present)
  const rightIcons = useMemo(() => {
    const icons = [];
    const hasMeaningLangIcon = hasMeanings && meaningLanguages.length > 1;
    const hasTranslateIcon = languages && languages.length > 1;

    // Hide dark/light switch if all 3 feature icons (Meaning, Meaning Lang, Translate) are present
    const hideThemeForThreeIcons =
      hasMeanings && hasMeaningLangIcon && hasTranslateIcon;

    if (showDarkSwitch && !hideThemeForThreeIcons) {
      icons.push({ iconName: 'theme-light-dark', onPress: toggleTheme });
    }

    if (hasMeanings) {
      icons.push({
        iconName: showMeanings ? 'book-open-variant' : 'book-outline',
        onPress: () => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setShowMeanings(prev => !prev);
        },
      });
      if (hasMeaningLangIcon) {
        icons.push({
          iconName: 'subtitles-outline',
          onPress: () => setShowMeaningLanguageModal(true),
        });
      }
    }

    if (hasTranslateIcon) {
      icons.push({
        iconName: 'translate',
        onPress: () => setShowLanguageModal(true),
      });
    }

    icons.push({ iconName: 'magnify', onPress: () => setSearchOpen(true) });

    return icons.slice(0, 4);
  }, [
    showDarkSwitch,
    toggleTheme,
    hasMeanings,
    showMeanings,
    meaningLanguages,
    languages,
  ]);

  const searchHeaderIcons = useMemo(
    () => [
      { iconName: 'chevron-up', onPress: () => jumpMatch(-1) },
      { iconName: 'chevron-down', onPress: () => jumpMatch(1) },
      { iconName: 'close', onPress: closeSearch },
    ],
    [jumpMatch, closeSearch],
  );

  // ✅ Handle hardware back press cleanly & stop audio when leaving reader screen
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (searchOpen) {
          closeSearch();
          return true;
        }
        stopAudioTrack();
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate(SCREEN_NAMES.LIST, { type });
        return true;
      };
      const sub = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress,
      );
      return () => {
        sub.remove();
        stopAudioTrack();
      };
    }, [navigation, type, searchOpen, closeSearch]),
  );

  // 🔹 Render item callback using modular components
  const renderItem = useCallback(
    ({ item: contentItem, index }) => {
      const contentType = contentItem.type || 'paragraph';
      const fontFamily = getFontForLanguage(
        readerData?.fonts,
        currentLanguage,
        contentType,
      );
      const highlight = highlightByBlock.get(index);

      let content = null;
      if (contentType === 'paragraph') {
        content = (
          <ReaderParagraph
            item={contentItem}
            globalAudio={readerData?.audio}
            fontFamily={fontFamily}
            font={font}
            currentLanguage={currentLanguage}
            showMeanings={showMeanings}
            meaningLanguage={meaningLanguage}
            highlight={highlight}
            blockIndex={index}
            onLineLayout={handleLineLayout}
          />
        );
      } else if (contentType === 'subheading') {
        content = (
          <ReaderSubheading
            title={contentItem.title}
            fontFamily={fontFamily}
            font={font}
            highlight={highlight}
          />
        );
      }

      return (
        <View
          onLayout={event => {
            blockLayoutsRef.current[index] = event.nativeEvent.layout.y;
          }}
        >
          {content}
        </View>
      );
    },
    [
      readerData?.fonts,
      readerData?.audio,
      currentLanguage,
      font,
      showMeanings,
      meaningLanguage,
      highlightByBlock,
      handleLineLayout,
    ],
  );

  const matchCount = !debouncedQuery
    ? ''
    : matches.length
    ? `${safeActiveMatchIndex + 1}/${matches.length}`
    : '0';

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppBar
        title={displayTitle}
        rightIcons={searchOpen ? searchHeaderIcons : rightIcons}
        onBackPress={searchOpen ? closeSearch : undefined}
        titleNode={
          searchOpen ? (
            <View style={styles.searchHeader}>
              <SearchBar
                placeholder="Search in English"
                value={searchValue}
                onChangeText={setSearchValue}
                onClear={() => setSearchValue('')}
                autoFocus
                returnKeyType="search"
                onSubmitEditing={() => jumpMatch(1)}
                style={styles.searchBar}
              />
              {matchCount ? (
                <MyText style={styles.searchCount}>{matchCount}</MyText>
              ) : null}
            </View>
          ) : undefined
        }
      />

      <View style={styles.readingColumn}>
        <ReaderAudioButton
          audioUrl={readerData?.audio?.url}
          isTopPlayer={true}
          title={item?.title}
          displayTitle={displayTitle}
        />

        <MaterialSlider
          value={font}
          onValueChange={previewFont}
          onCommit={updateFont}
          min={15}
          max={30}
          step={1}
        />

        <ContentStatus state={state} />
        {searchOpen && debouncedQuery.trim() && matches.length === 0 && (
          <View style={styles.noMatches}>
            <MyText style={[styles.noMatchesText, { color: theme.colors.onSurfaceVariant }]}>
              No matches found
            </MyText>
          </View>
        )}
        <FlatList
          ref={listRef}
          data={readerData?.content}
          keyExtractor={(_item, index) => index.toString()}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 60 }}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews
          initialNumToRender={10}
          windowSize={5}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          onScrollToIndexFailed={onScrollToIndexFailed}
          keyboardShouldPersistTaps="handled"
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          key={item.dataUrl}
          ListEmptyComponent={
            readerData ? <NoDataCard title="No content available" /> : null
          }
        />

        {/* 🌟 Floating Scroll to Top Button */}
        <Animated.View
          pointerEvents={visible ? 'box-none' : 'none'}
          style={animation}
        >
          <ScrolltoTopIcon
            visible={visible}
            onPress={scrollToTop}
            align="right"
          />
        </Animated.View>
      </View>

      <BottomSheetModal
        title={'Choose Language'}
        visible={showLanguageModal}
        closeModal={() => setShowLanguageModal(false)}
      >
        {languages?.map(language => (
          <IconList
            key={language}
            title={LANGUAGE_MAPPER[language] || language.toUpperCase()}
            leftIcon="translate-variant"
            subtitle={`Change language to ${
              LANGUAGE_MAPPER[language] || language
            }`}
            onPress={() => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              setCurrentLanguage(language);
              setShowLanguageModal(false);
            }}
            rightContent={
              currentLanguage === language ? (
                <MaterialDesignIcons
                  name="check-decagram"
                  size={24}
                  color={theme.colors.primary}
                />
              ) : null
            }
          />
        ))}
      </BottomSheetModal>

      {/* 🔹 Meaning Language Selector Modal */}
      <BottomSheetModal
        title={'Choose Meaning Language'}
        visible={showMeaningLanguageModal}
        closeModal={() => setShowMeaningLanguageModal(false)}
      >
        {meaningLanguages?.map(lang => (
          <IconList
            key={lang}
            title={LANGUAGE_MAPPER[lang] || lang.toUpperCase()}
            leftIcon="subtitles-outline"
            subtitle={`Display meanings in ${LANGUAGE_MAPPER[lang] || lang}`}
            onPress={() => handleSelectMeaningLanguage(lang)}
            rightContent={
              (meaningLanguage || currentLanguage) === lang ? (
                <MaterialDesignIcons
                  name="check-decagram"
                  size={24}
                  color={theme.colors.primary}
                />
              ) : null
            }
          />
        ))}
      </BottomSheetModal>
    </View>
  );
};

const styles = StyleSheet.create({
  readingColumn: { flex: 1, width: '100%', maxWidth: 800, alignSelf: 'center' },
  searchHeader: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchBar: {
    flex: 1,
    marginVertical: 0,
    paddingVertical: 2,
  },
  searchCount: {
    fontSize: 13,
    marginLeft: 8,
    marginBottom: 0,
  },
  noMatches: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: 'center',
  },
  noMatchesText: {
    fontSize: 14,
    marginBottom: 0,
  },
});

export default ReaderScreen;
