/**
 * 从文本中提取关键词并计算权重
 * @param {string[]} texts - 文本数组
 * @param {number} minLength - 最小词长度
 * @param {number} maxWords - 最大返回词数
 * @returns {Array<{text: string, weight: number}>} 词云数据
 */
export function extractKeywords(texts, minLength = 2, maxWords = 30) {
  if (!texts || texts.length === 0) {
    console.log('extractKeywords: 输入文本为空');
    return [];
  }

  // 中文停用词（常见无意义词）
  const stopWords = new Set([
    '的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这',
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them'
  ]);

  // 合并所有文本
  const allText = texts.join(' ');
  console.log('extractKeywords: 合并后的文本:', allText.substring(0, 100));

  // 分词：支持中英文
  // 中文：提取2-6字的词组（支持更长的词组）
  // 英文：提取单词
  const words = [];
  
  // 处理中文：提取2-6字的词组，并提取所有可能的子词组
  const chinesePattern = /[\u4e00-\u9fa5]{2,6}/g;
  const chineseMatches = allText.match(chinesePattern) || [];
  console.log('extractKeywords: 中文匹配:', chineseMatches);
  
  // 对于每个匹配的中文词组，提取所有可能的子词组（2-4字）
  chineseMatches.forEach(match => {
    // 提取2字词组
    for (let i = 0; i <= match.length - 2; i++) {
      const word = match.substring(i, i + 2);
      if (!stopWords.has(word)) {
        words.push(word);
      }
    }
    // 提取3字词组
    for (let i = 0; i <= match.length - 3; i++) {
      const word = match.substring(i, i + 3);
      if (!stopWords.has(word)) {
        words.push(word);
      }
    }
    // 提取4字词组
    for (let i = 0; i <= match.length - 4; i++) {
      const word = match.substring(i, i + 4);
      if (!stopWords.has(word)) {
        words.push(word);
      }
    }
  });

  // 处理英文：提取单词（最小2个字母）
  const englishPattern = /[a-zA-Z]{2,}/g;
  const englishMatches = allText.match(englishPattern) || [];
  console.log('extractKeywords: 英文匹配:', englishMatches);
  englishMatches.forEach(word => {
    const lowerWord = word.toLowerCase();
    if (!stopWords.has(lowerWord)) {
      words.push(lowerWord);
    }
  });
  
  console.log('extractKeywords: 提取后的词列表:', words);

  // 统计词频
  const wordCount = {};
  words.forEach(word => {
    wordCount[word] = (wordCount[word] || 0) + 1;
  });

  // 转换为词云数据格式，按频率排序
  const wordCloudData = Object.entries(wordCount)
    .map(([text, count]) => ({
      text,
      weight: count
    }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxWords);

  console.log('extractKeywords: 最终词云数据:', wordCloudData);
  return wordCloudData;
}

