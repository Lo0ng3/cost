import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || '页面加载遇到问题' };
  }

  componentDidCatch(error) {
    if (__DEV__) console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <View style={styles.root}>
        <Text style={styles.title}>出了点小问题</Text>
        <Text style={styles.msg}>{this.state.message}</Text>
        <Pressable
          onPress={() => this.setState({ hasError: false, message: '' })}
          style={styles.btn}
        >
          <Text style={styles.btnText}>重新加载</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#F4F6F9',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0B0D12',
    marginBottom: 8,
  },
  msg: {
    fontSize: 13,
    color: '#5E6675',
    textAlign: 'center',
    marginBottom: 20,
  },
  btn: {
    backgroundColor: '#1D63ED',
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 14,
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
