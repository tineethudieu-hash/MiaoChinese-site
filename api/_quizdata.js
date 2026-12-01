// Bộ câu hỏi "Ôn nhanh Bài 23". Đáp án đúng chỉ nằm ở máy chủ, chỉ gửi cho thiết bị sau khi khóa câu.
// ans = chỉ số đáp án đúng (0=A … 3=D). Rà soát: mỗi câu chỉ có một đáp án đúng.
module.exports = {
  title: 'Ôn nhanh Bài 23',
  questions: [
    { p: '邮局___图书馆西边。', o: ['有', '在', '往', '从'], ans: 1,
      zh: '邮局在图书馆西边。', py: 'Yóujú zài túshūguǎn xībian.',
      why: '在 cho biết bưu điện nằm ở đâu: vật + 在 + phương vị.' },
    { p: '学校里边___邮局吗？', o: ['离', '往', '在', '有'], ans: 3,
      zh: '学校里边有邮局吗？', py: 'Xuéxiào lǐbian yǒu yóujú ma?',
      why: 'Dùng 有 để hỏi ở một nơi có gì.' },
    { p: '图书馆东边___什么地方？', o: ['是', '在', '离', '往'], ans: 0,
      zh: '图书馆东边是什么地方？', py: 'Túshūguǎn dōngbian shì shénme dìfang?',
      why: '是 dùng để xác định chỗ đó là nơi nào.' },
    { p: 'Cụm nào có nghĩa là “cửa hàng ở phía đông bưu điện”?', o: ['商店的东边', '东边的邮局', '邮局东边的商店', '商店东边的邮局'], ans: 2,
      zh: '邮局东边的商店', py: 'yóujú dōngbian de shāngdiàn',
      why: 'Cả cụm 邮局东边 đứng trước 的 để bổ nghĩa cho 商店.' },
    { p: '博物馆___这儿有多远？', o: ['往', '离', '在', '有'], ans: 1,
      zh: '博物馆离这儿有多远？', py: 'Bówùguǎn lí zhèr yǒu duō yuǎn?',
      why: '离 lấy 这儿 làm mốc để hỏi khoảng cách.' },
    { p: '___这儿到博物馆大概有七八百米。', o: ['是', '往', '到', '从'], ans: 3,
      zh: '从这儿到博物馆大概有七八百米。', py: 'Cóng zhèr dào bówùguǎn dàgài yǒu qī bā bǎi mǐ.',
      why: '从 đánh dấu điểm xuất phát và đi với 到 để nêu điểm đến.' },
    { p: '到红绿灯那儿___左拐。', o: ['往', '从', '离', '有'], ans: 0,
      zh: '到红绿灯那儿往左拐。', py: 'Dào hónglǜdēng nàr wǎng zuǒ guǎi.',
      why: '往左 chỉ hướng rẽ.' },
    { p: 'Câu nào hỏi “Từ đây đến bảo tàng xa bao nhiêu?”', o: ['博物馆在哪儿？', '离这儿远吗？', '从这儿到博物馆有多远？', '从这儿怎么走？'], ans: 2,
      zh: '从这儿到博物馆有多远？', py: 'Cóng zhèr dào bówùguǎn yǒu duō yuǎn?',
      why: '有多远 hỏi khoảng cách; 远吗 chỉ hỏi có xa hay không.' },
    { p: '“Khoảng 500–600 mét” nói thế nào?', o: ['五六十米', '五六百米', '五百六十米', '五六公里'], ans: 1,
      zh: '五六百米', py: 'wǔ liù bǎi mǐ',
      why: 'Hai số liền nhau chỉ số xấp xỉ: 五六百米.' },
    { p: 'Chọn câu phủ định đúng của 学校里边有邮局。', o: ['学校里边不是邮局。', '学校里边有没邮局。', '学校里边没有邮局。', '学校里边不有邮局。'], ans: 2,
      zh: '学校里边没有邮局。', py: 'Xuéxiào lǐbian méiyǒu yóujú.',
      why: 'Phủ định của 有 là 没有, không nói 不有.' }
  ]
};
