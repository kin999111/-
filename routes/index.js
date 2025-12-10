const express = require('express');
const router = express.Router();

const exercises = {
  '胸': [
    { name: 'ベンチプレス', mets: 6.0 },
    { name: '腕立て伏せ', mets: 8.0 },
    { name: 'ダンベルフライ', mets: 4.0 }
  ],
  '背中': [
    { name: 'デッドリフト', mets: 8.0 },
    { name: '懸垂', mets: 8.0 },
    { name: 'ベントオーバーロウ', mets: 6.0 }
  ],
  '脚': [
    { name: 'スクワット', mets: 5.0 },
    { name: 'レッグプレス', mets: 4.0 },
    { name: 'ランジ', mets: 4.0 }
  ],
  '肩': [
    { name: 'ショルダープレス', mets: 5.0 },
    { name: 'サイドレイズ', mets: 3.0 }
  ],
  '腕': [
    { name: 'アームカール', mets: 3.0 },
    { name: 'トライセップスエクステンション', mets: 3.0 }
  ],
  '腹': [
    { name: '腹筋運動', mets: 8.0 },
    { name: 'プランク', mets: 2.5 }
  ],
  '有酸素': [
    { name: 'ウォーキング', mets: 3.5 },
    { name: 'ジョギング', mets: 7.0 },
    { name: 'ランニング', mets: 11.5 },
    { name: 'サイクリング', mets: 7.5 },
    { name: '水泳（クロール）', mets: 8.0 }
  ]
};

/* GET home page. */
router.get('/', function(req, res, next) {
  res.render('index', {
    title: 'マッチョメイト',
    user: null
  });
});

/* GET exercises API. */
router.get('/api/exercises', function(req, res, next) {
  const part = req.query.part;
  if (part && exercises[part]) {
    res.json(exercises[part]);
  } else {
    // partが指定されていない、または無効な場合は、すべての部位のリストを返す
    res.json(Object.keys(exercises));
  }
});

module.exports = router;