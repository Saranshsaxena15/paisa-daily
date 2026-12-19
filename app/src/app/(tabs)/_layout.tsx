import React from 'react';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '@/components/TabBar';
import { useStore } from '@/lib/store';
import { C } from '@/lib/theme';

export default function TabsLayout() {
  const { ready, phone, profile } = useStore();
  if (ready && !phone) return <Redirect href="/welcome" />;
  if (ready && !profile) return <Redirect href="/setup" />;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}
    >
      <Tabs.Screen name="today" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="insights" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
