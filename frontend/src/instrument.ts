import { initializeSentry } from './utils/initSDK';

// pageload 스팬과 웹 바이탈·에러 수집을 가능한 한 일찍 시작하려고
// 다른 모듈이 평가되기 전에 init하도록 index.tsx의 첫 import로 둔다.
initializeSentry();
