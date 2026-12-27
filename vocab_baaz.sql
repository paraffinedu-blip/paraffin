-- Vocab Baaz: বই → গ্রুপ → শব্দ
-- এটা চালানো ঐচ্ছিক: সাইট deploy হলে প্রথম রিকোয়েস্টেই এই টেবিলগুলো নিজে থেকে তৈরি হয়।
-- তবু চাইলে phpMyAdmin → SQL ট্যাবে paste করে আগেই চালিয়ে নিতে পারো (বারবার চালালেও ক্ষতি নেই)।

CREATE TABLE IF NOT EXISTS `vocab_books` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `group_count` int(11) NOT NULL DEFAULT 0,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `vocab_words` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `book_id` int(11) NOT NULL,
  `group_no` int(11) NOT NULL DEFAULT 1,
  `pos` int(11) NOT NULL DEFAULT 0,
  `word` varchar(120) NOT NULL,
  `pos_tag` varchar(30) NOT NULL DEFAULT '',
  `pron` varchar(160) NOT NULL DEFAULT '',
  `bn` varchar(300) NOT NULL DEFAULT '',
  `en` varchar(500) NOT NULL DEFAULT '',
  `syn` varchar(400) NOT NULL DEFAULT '',
  `ant` varchar(400) NOT NULL DEFAULT '',
  `ex_en` varchar(500) NOT NULL DEFAULT '',
  `ex_bn` varchar(500) NOT NULL DEFAULT '',
  `image_url` varchar(255) NOT NULL DEFAULT '',
  `image_credit` varchar(80) NOT NULL DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_vw_group` (`book_id`,`group_no`,`pos`),
  CONSTRAINT `vocab_words_ibfk_1` FOREIGN KEY (`book_id`) REFERENCES `vocab_books` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- শুরুর ৬টি বই (টেবিল খালি থাকলেই যোগ হয়; গ্রুপ সংখ্যা পরে Admin → Vocab Baaz থেকে বদলানো যাবে)
INSERT INTO `vocab_books` (`name`,`group_count`,`sort_order`)
SELECT * FROM (
  SELECT 'Barron''s 333' AS n, 34 AS g, 1 AS s UNION ALL
  SELECT 'Barron''s 800', 80, 2 UNION ALL
  SELECT 'GMAT 28 Group', 28, 3 UNION ALL
  SELECT 'Word Smart', 50, 4 UNION ALL
  SELECT 'Magoosh 1000', 100, 5 UNION ALL
  SELECT 'Previous Question', 0, 6
) AS seed WHERE NOT EXISTS (SELECT 1 FROM `vocab_books`);
