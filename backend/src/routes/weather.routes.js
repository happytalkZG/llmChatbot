import express from 'express';

const router = express.Router();

// GET /api/weather
router.get('/', async (req, res) => {
  try {
    const { city } = req.query;
    
    if (!city) {
      return res.status(400).json({
        error: '도시 이름을 입력해주세요.',
        example: '/api/weather?city=서울'
      });
    }

    // 간단한 모의 날씨 데이터
    const weatherData = {
      city: city,
      temperature: Math.floor(Math.random() * 30) + 5, // 5~35도 사이
      humidity: Math.floor(Math.random() * 40) + 40, // 40~80% 사이
      condition: ['맑음', '구름 조금', '흐림', '비', '눈'][Math.floor(Math.random() * 5)],
      windSpeed: Math.floor(Math.random() * 20) + 5, // 5~25 km/h
      timestamp: new Date().toISOString()
    };

    res.json({
      success: true,
      data: weatherData
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// GET /api/weather/:city - 특정 도시 날씨
router.get('/:city', async (req, res) => {
  try {
    const { city } = req.params;
    
    // 특정 도시에 대한 상세 날씨 데이터
    const detailedWeather = {
      city: city,
      current: {
        temperature: Math.floor(Math.random() * 30) + 5,
        feelsLike: Math.floor(Math.random() * 30) + 5,
        humidity: Math.floor(Math.random() * 40) + 40,
        condition: ['맑음', '구름 조금', '흐림', '비', '눈'][Math.floor(Math.random() * 5)],
        windSpeed: Math.floor(Math.random() * 20) + 5,
        windDirection: ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.floor(Math.random() * 8)],
        pressure: Math.floor(Math.random() * 20) + 1000,
        visibility: Math.floor(Math.random() * 10) + 5,
        uvIndex: Math.floor(Math.random() * 11)
      },
      forecast: {
        today: {
          high: Math.floor(Math.random() * 10) + 25,
          low: Math.floor(Math.random() * 10) + 10,
          condition: '맑음'
        },
        tomorrow: {
          high: Math.floor(Math.random() * 10) + 23,
          low: Math.floor(Math.random() * 10) + 8,
          condition: '구름 조금'
        }
      },
      lastUpdated: new Date().toISOString()
    };

    res.json({
      success: true,
      data: detailedWeather
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;