import { archiveCurrentGame } from '../store/gameHistory';
import { useGameStore } from '../store/gameStore';
import React, { useEffect } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { Colors } from '../theme/colors';

export function useHostHeader(navigation: any, title: string, resetGameProgress: () => void) {
  useEffect(() => {
    navigation.setOptions({ title, headerLeft: () => <TouchableOpacity accessibilityLabel="回首頁" onPress={async () => {
      const state = useGameStore.getState();
      await archiveCurrentGame({ outcome: state.winResult ? 'win' : 'abandoned' });
      resetGameProgress(); navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));
    }} style={{ paddingHorizontal: 4, paddingVertical: 6 }}><Text style={{ color: Colors.text, fontSize: 22, fontWeight: 'bold' }}>⌂</Text></TouchableOpacity>, headerRight: () => null });
  }, [navigation, title, resetGameProgress]);
}
