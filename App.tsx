import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform, View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Colors } from './src/theme/colors';
import HomeScreen from './src/screens/HomeScreen';
import RulesScreen from './src/screens/RulesScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ConfigScreen from './src/screens/ConfigScreen';
import SetupScreen from './src/screens/SetupScreen';
import OrderScreen from './src/screens/OrderScreen';
import NightScreen from './src/screens/NightScreen';
import ResultScreen from './src/screens/ResultScreen';
import DayScreen from './src/screens/DayScreen';
import HistoryListScreen from './src/screens/HistoryListScreen';
import HistoryDetailScreen from './src/screens/HistoryDetailScreen';

export type RootStackParamList = {
  Main: undefined;
  Config: undefined;
  Setup: undefined;
  Order: undefined;
  Night: undefined;
  Result: undefined;
  Day: undefined;
  HistoryDetail: { id: string };
};

export type MainTabParamList = {
  Play: undefined;
  Rules: undefined;
  History: undefined;
  Settings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();
const isWeb = Platform.OS === 'web';

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: Colors.text,
        tabBarInactiveTintColor: Colors.textDim,
        tabBarLabelStyle: styles.tabLabel,
        tabBarItemStyle: styles.tabItem,
        tabBarShowLabel: true,
        tabBarIconStyle: { display: 'none' },
      }}
    >
      <Tab.Screen name="Play" component={HomeScreen} options={{ title: '遊玩' }} />
      <Tab.Screen name="Rules" component={RulesScreen} options={{ title: '規則' }} />
      <Tab.Screen name="History" component={HistoryListScreen} options={{ title: '紀錄' }} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: '設定' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.outer}>
      <SafeAreaProvider style={styles.safeArea}>
        <View style={[styles.inner, isWeb && styles.innerWeb]}>
          <NavigationContainer>
            <StatusBar style="light" />
            <Stack.Navigator
              screenOptions={{
                headerStyle: { backgroundColor: Colors.surface },
                headerTintColor: Colors.text,
                headerTitleStyle: { fontWeight: 'bold' },
                contentStyle: { backgroundColor: Colors.background },
                animation: 'slide_from_right',
              }}
            >
              <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
              <Stack.Screen name="Config" component={ConfigScreen} options={{ title: '選擇配置' }} />
              <Stack.Screen name="Setup" component={SetupScreen} options={{ title: '角色設定' }} />
              <Stack.Screen name="Order" component={OrderScreen} options={{ title: '夜晚順序調整' }} />
              <Stack.Screen name="Night" component={NightScreen} options={{ headerBackVisible: false }} />
              <Stack.Screen name="Result" component={ResultScreen} options={{ headerBackVisible: false }} />
              <Stack.Screen name="Day" component={DayScreen} options={{ headerBackVisible: false }} />
              <Stack.Screen name="HistoryDetail" component={HistoryDetailScreen} options={{ title: '對局紀錄' }} />
            </Stack.Navigator>
          </NavigationContainer>
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    backgroundColor: isWeb ? '#0e0a14' : Colors.background,
    alignItems: 'center',
    ...(isWeb && { height: '100dvh' as any, overflow: 'hidden' as any }),
  },
  safeArea: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
  },
  inner: {
    flex: 1,
    width: '100%',
    overflow: 'hidden' as any,
  },
  innerWeb: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#2a2238',
  },
  tabBar: {
    backgroundColor: Colors.tabBar,
    borderTopColor: Colors.surfaceLight,
    height: 58,
    paddingTop: 8,
    paddingBottom: 8,
  },
  tabItem: { paddingVertical: 4 },
  tabLabel: { fontSize: 14, fontWeight: '700' },
});
