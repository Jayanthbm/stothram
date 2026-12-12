// src/screens/HomeScreen.js

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  View,
  StyleSheet,
  LayoutAnimation,
  BackHandler,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useTheme } from '../contexts/themeContext';
import AppBar from '../components/AppBar';
import Card from '../components/Card';
import { CACHED_DATA_KEYS, DATA_URLS, SCREEN_NAMES } from '../utils/constants';
import { dataHelper, preFetcher } from '../utils/dataUtils';
import BottomSheetModal from '../components/BottomSheetModal';
import IconList from '../components/IconList';
import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import MyText from '../components/MyText';

import useGridLayout, { GRID_GAP } from '../utils/useGridLayout';

const HomeScreen = () => {
  const { theme, toggleTheme, showDarkSwitch } = useTheme();
  const navigation = useNavigation();
  const { columns, cardWidth, wide, gridWidth } = useGridLayout(3);
  const [types, setTypes] = useState([]);
  const [showExitModal, setShowExitModal] = useState(false);

  // 🔹 Right icons (theme + toggle view)
  const rightIcons = useMemo(() => {
    const icons = [];
    if (showDarkSwitch) {
      icons.push({ iconName: 'theme-light-dark', onPress: toggleTheme });
    }
    icons.push({
      iconName: 'cog',
      onPress: () => navigation.navigate(SCREEN_NAMES.SETTINGS),
    });
    return icons;
  }, [showDarkSwitch, toggleTheme, navigation]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const fetchedData = await dataHelper(
          CACHED_DATA_KEYS.HOME,
          DATA_URLS.HOME,
          SCREEN_NAMES.HOME,
        );
        if (fetchedData) {
          setTypes(fetchedData?.data || []);
          preFetcher(fetchedData?.data, SCREEN_NAMES.LIST);
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        }
      } catch (error) {
        console.error('Error fetching data:', error);
      }
    };
    fetchData();
  }, []);

  const handleTypePress = useCallback(
    type => {
      navigation.navigate(SCREEN_NAMES.LIST, { type, title: type.title });
    },
    [navigation],
  );

  const renderItem = ({ item, index }) => {
    const isLastOdd =
      columns === 2 && types.length % 2 !== 0 && index === types.length - 1;
    const ICON_SIZE = Math.min(cardWidth * 0.5, 60);

    return (
      <Card
        accessibilityRole="button"
        accessibilityLabel={item.title}
        style={{
          width: isLastOdd ? gridWidth - GRID_GAP * 2 : cardWidth,
          height: wide ? 164 : 130,
          ...(wide && { marginVertical: 0 }),
        }}
        onPress={() => handleTypePress(item)}
      >
        <View style={styles.cardInner}>
          <MaterialDesignIcons
            name={item.icon_new}
            size={ICON_SIZE}
            color={theme.colors.primary}
          />
          <MyText style={[styles.title, wide && { fontSize: 18 }]}>
            {item.title}
          </MyText>
        </View>
      </Card>
    );
  };

  // ✅ Handle hardware back only when screen focused
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        setShowExitModal(true);
        return true;
      };
      const sub = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress,
      );
      return () => sub.remove();
    }, []),
  );
  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <AppBar showBack={false} rightIcons={rightIcons} title="Stothram" />

      <View style={styles.flexWrapper}>
        <View
          style={[
            styles.bottomAlign,
            { width: gridWidth },
            wide && styles.wideGrid,
          ]}
        >
          <FlatList
            data={types}
            keyExtractor={(item, index) =>
              item.id?.toString() || `key-${index}`
            }
            renderItem={renderItem}
            key={columns}
            numColumns={columns}
            columnWrapperStyle={styles.row}
            contentContainerStyle={[
              styles.listContent,
              wide && styles.centered,
            ]}
            showsVerticalScrollIndicator={false}
            initialNumToRender={6}
            windowSize={10}
            accessibilityLabel="Stothram category list"
            accessible
          />
        </View>
      </View>
      <BottomSheetModal
        title={'Do you want to exit?'}
        visible={showExitModal}
        closeModal={() => setShowExitModal(false)}
      >
        <IconList
          keyName="exit-yes"
          leftIcon="exit-to-app"
          title="Yes, Exit"
          subtitle="Close the Stothram app"
          onPress={() => {
            LayoutAnimation.configureNext(
              LayoutAnimation.Presets.easeInEaseOut,
            );
            setShowExitModal(false);
            setTimeout(() => BackHandler.exitApp(), 180);
          }}
          rightContent={
            <MaterialDesignIcons
              name="check-decagram"
              size={24}
              color={theme.colors.primary}
            />
          }
        />
        <IconList
          keyName="exit-cancel"
          leftIcon="close-circle-outline"
          title="No, Stay"
          subtitle="Stay on the Home screen"
          onPress={() => {
            LayoutAnimation.configureNext(
              LayoutAnimation.Presets.easeInEaseOut,
            );
            setShowExitModal(false);
          }}
          rightContent={
            <MaterialDesignIcons
              name="close"
              size={22}
              color={theme.colors.onSurfaceVariant}
            />
          }
        />
      </BottomSheetModal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flexWrapper: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  listContent: { paddingHorizontal: GRID_GAP, paddingBottom: 60 },
  row: {
    justifyContent: 'space-between',
    marginBottom: GRID_GAP,
  },
  bottomAlign: {
    alignSelf: 'center',
    marginBottom: 20,
  },
  wideGrid: { flex: 1, marginBottom: 0 },
  centered: {
    flexGrow: 1,
    paddingVertical: GRID_GAP,
    paddingBottom: 0,
    justifyContent: 'center',
  },
  cardInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: {
    marginTop: 6,
    fontSize: 15,
    fontWeight: '600',
  },
});

export default HomeScreen;
