import { StatusBar } from 'expo-status-bar';
import { StyleSheet, SafeAreaView, Platform } from 'react-native';
import { WebView } from 'react-native-webview';

export default function App() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar hidden={true} />
      <WebView
        source={{ uri: 'https://odiyanright.vercel.app/' }}
        style={{ flex: 1 }}
        allowsInlineMediaPlayback={true}
        bounces={false}
        scrollEnabled={false}
        javaScriptEnabled={true}
        domStorageEnabled={true}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    // Handle Android notch if SafeAreaView isn't enough
    paddingTop: Platform.OS === 'android' ? 25 : 0,
  },
});
