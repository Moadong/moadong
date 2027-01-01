export const colors = {
  // Primary Color : 서비스 메인 브랜드 컬러
  primary: {
    950: '#F45113',
    900: '#FF5414',
    800: '#FF7543',
    700: '#FF9F7C',
    600: '#FFDED2',
    500: '#FFECE5',
  },

  // Secondary Color : 태그/상태/보조 강조 컬러
  secondary: {
    1: {
      main: '#FF7DA4',
      back: '#FFF0F4',
      tag: '#FFEBF1',
    },
    2: {
      main: '#FFD54A',
      back: '#FFF9E5',
      tag: '#FFF6D6',
    },
    3: {
      main: '#5FD8C0',
      back: '#EBFAF7',
      tag: '#E3FAF5',
    },
    4: {
      main: '#7094FF',
      back: '#EFF3FF',
      tag: '#E5ECFF',
    },
    5: {
      main: '#FFA04D',
      back: '#FFF5E5',
      tag: '#FFF2DB',
    },
    6: {
      main: '#C379F6',
      back: '#FAF2FF',
      tag: '#F7EBFF',
    },
  },

  // Accent Color : 상태/의미 전달용 강조 컬러
  accent: {
    1: {
      950: '#3EA6FF',
      900: '#3DBBFF',
      800: '#73CEFF',
      700: '#D9F2FF',
      600: '#E5F6FF',
      500: '#F2FBFF',
    },
    2: {
      // 900은 흰 배경 대비 1.84라 테두리·글자에 쓰기 어렵다. 950은 대비 3.5:1이라 테두리·큰 글자(3:1)용이고, 일반 글자(4.5:1)에는 부족하다
      950: '#169B76',
      900: '#49D5AD',
      500: '#EBFAF1',
    },
    3: {
      500: '#FFE8E8',
    },
  },

  // Base Color : 기본 배경/텍스트
  base: {
    white: '#FFFFFF',
    black: '#111111',
  },

  shadow: {
    dropdown: 'rgb(0 0 0 / 10%)',
  },

  // Neutral Color : 텍스트/라인/배경용 무채색
  gray: {
    50: '#FAFAFA',
    100: '#F5F5F5',
    200: '#F2F2F2',
    250: '#EFEFEF',
    300: '#EBEBEB',
    400: '#DCDCDC',
    500: '#C5C5C5',
    600: '#989898',
    650: '#898989',
    700: '#787878',
    750: '#6B6B6B',
    800: '#4B4B4B',
    900: '#3A3A3A',
    // 시안의 gray[800] 위에 검정 20%를 두 겹 덮은 합성색
    925: '#303030',
    950: '#191919',
  },

  // Red Color : 오류 문구와 테두리용 빨강 (흰 배경 대비 6.57:1)
  red: {
    700: '#B42318',
  },

  // Social Brand Color : 소셜 로그인 브랜드 컬러
  social: {
    kakao: '#FEE500',
  },
} as const;
