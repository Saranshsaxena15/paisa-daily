import React from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { useStore } from '@/lib/store';
import { C } from '@/lib/theme';

export default function Gate() {
  const { ready, phone, profile } = useStore();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  if (!phone) return <Redirect href="/welcome" />;
  if (!profile) return <Redirect href="/setup" />;
  return <Redirect href="/today" />;
}
