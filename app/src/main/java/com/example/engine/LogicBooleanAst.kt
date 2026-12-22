package com.example.engine

data class LogicContext(
    val hp: Float = 80f,
    val maxHp: Float = 100f,
    val ammo: Float = 2f,
    val energy: Float = 25f,
    val isMoving: Boolean = false,
    val enemyInRange: Boolean = true,
    val airborne: Boolean = false,
    val level: Float = 1f
)

data class LogicPreset(
    val id: String,
    val name: String,
    val expression: String
)

val LOGIC_BOOLEAN_PRESETS = listOf(
    LogicPreset("low_hp_retreat", "تراجع عند الخطر", "hp < 40 and not isMoving"),
    LogicPreset("ready_strike", "جاهز للاشتباك", "enemyInRange and ammo >= 1 and energy > 15"),
    LogicPreset("air_override", "سيادة جوية", "(airborne and hp > 30) or level >= 3"),
    LogicPreset("complex_gate", "بوابة تكتيكية مركبة", "not (hp <= 20) and (ammo > 0 or energy >= 40) and enemyInRange")
)

sealed class LogicAstNode {
    data class Literal(val value: Any) : LogicAstNode() // Boolean or Float
    data class Identifier(val name: String) : LogicAstNode()
    data class UnaryNot(val operand: LogicAstNode) : LogicAstNode()
    data class Binary(val op: String, val left: LogicAstNode, val right: LogicAstNode) : LogicAstNode()
}

data class LogicTraceNode(
    val label: String,
    val value: String,
    val resultBool: Boolean? = null,
    val children: List<LogicTraceNode> = emptyList()
)

data class LogicCompileResult(
    val ast: LogicAstNode?,
    val error: String? = null
)

object LogicBooleanAst {

    private data class Token(val type: String, val text: String)

    private fun tokenize(src: String): List<Token> {
        val out = mutableListOf<Token>()
        var i = 0
        while (i < src.length) {
            val c = src[i]
            when {
                c.isWhitespace() -> i++
                c == '(' -> { out.add(Token("LP", "(")); i++ }
                c == ')' -> { out.add(Token("RP", ")")); i++ }
                i + 1 < src.length && src.substring(i, i + 2) in listOf("==", "!=", ">=", "<=") -> {
                    out.add(Token("OP", src.substring(i, i + 2))); i += 2
                }
                c == '>' || c == '<' -> { out.add(Token("OP", c.toString())); i++ }
                c == '&' && i + 1 < src.length && src[i + 1] == '&' -> { out.add(Token("AND", "and")); i += 2 }
                c == '|' && i + 1 < src.length && src[i + 1] == '|' -> { out.add(Token("OR", "or")); i += 2 }
                c == '!' -> { out.add(Token("NOT", "not")); i++ }
                c.isDigit() || c == '.' -> {
                    val start = i
                    while (i < src.length && (src[i].isDigit() || src[i] == '.')) i++
                    out.add(Token("NUM", src.substring(start, i)))
                }
                c.isLetter() || c == '_' -> {
                    val start = i
                    while (i < src.length && (src[i].isLetterOrDigit() || src[i] == '_')) i++
                    val word = src.substring(start, i)
                    when (word.lowercase()) {
                        "and" -> out.add(Token("AND", "and"))
                        "or" -> out.add(Token("OR", "or"))
                        "not" -> out.add(Token("NOT", "not"))
                        "true" -> out.add(Token("BOOL", "true"))
                        "false" -> out.add(Token("BOOL", "false"))
                        else -> out.add(Token("ID", word))
                    }
                }
                else -> throw IllegalArgumentException("رمز غير متوقع: '$c'")
            }
        }
        return out
    }

    fun compile(expr: String): LogicCompileResult {
        if (expr.isBlank()) return LogicCompileResult(null, "التعبير فارغ.")
        return try {
            val tokens = tokenize(expr)
            var pos = 0
            fun peek(): Token? = tokens.getOrNull(pos)
            fun consume(): Token = tokens[pos++]

            lateinit var parseOr: () -> LogicAstNode

            fun parsePrimary(): LogicAstNode {
                val tok = peek() ?: throw IllegalArgumentException("نهاية غير متوقعة للتعبير.")
                return when (tok.type) {
                    "LP" -> {
                        consume()
                        val inner = parseOr()
                        if (peek()?.type != "RP") throw IllegalArgumentException("قوس إغلاق ')' مفقود.")
                        consume()
                        inner
                    }
                    "NUM" -> {
                        consume()
                        LogicAstNode.Literal(tok.text.toFloatOrNull() ?: throw IllegalArgumentException("رقم غير صالح: ${tok.text}"))
                    }
                    "BOOL" -> {
                        consume()
                        LogicAstNode.Literal(tok.text == "true")
                    }
                    "ID" -> {
                        consume()
                        LogicAstNode.Identifier(tok.text)
                    }
                    else -> throw IllegalArgumentException("رمز غير متوقع: ${tok.text}")
                }
            }

            fun parseCompare(): LogicAstNode {
                var left = parsePrimary()
                val next = peek()
                if (next != null && next.type == "OP") {
                    consume()
                    val right = parsePrimary()
                    left = LogicAstNode.Binary(next.text, left, right)
                }
                return left
            }

            fun parseNot(): LogicAstNode {
                return if (peek()?.type == "NOT") {
                    consume()
                    LogicAstNode.UnaryNot(parseNot())
                } else {
                    parseCompare()
                }
            }

            fun parseAnd(): LogicAstNode {
                var left = parseNot()
                while (peek()?.type == "AND") {
                    consume()
                    left = LogicAstNode.Binary("and", left, parseNot())
                }
                return left
            }

            parseOr = {
                var left = parseAnd()
                while (peek()?.type == "OR") {
                    consume()
                    left = LogicAstNode.Binary("or", left, parseAnd())
                }
                left
            }

            val root = parseOr()
            if (pos < tokens.size) {
                throw IllegalArgumentException("رموز زائدة بعد نهاية التعبير: ${tokens[pos].text}")
            }
            LogicCompileResult(root)
        } catch (e: Exception) {
            LogicCompileResult(null, e.message ?: "خطأ في التحليل النحوي.")
        }
    }

    private fun resolveVar(name: String, ctx: LogicContext): Any = when (name) {
        "hp" -> ctx.hp
        "maxHp" -> ctx.maxHp
        "ammo" -> ctx.ammo
        "energy" -> ctx.energy
        "level" -> ctx.level
        "isMoving" -> ctx.isMoving
        "enemyInRange" -> ctx.enemyInRange
        "airborne" -> ctx.airborne
        else -> 0f
    }

    private fun toBool(v: Any): Boolean = when (v) {
        is Boolean -> v
        is Float -> v != 0f
        else -> false
    }

    private fun toNum(v: Any): Float = when (v) {
        is Float -> v
        is Boolean -> if (v) 1f else 0f
        else -> 0f
    }

    fun evaluate(node: LogicAstNode, ctx: LogicContext): Boolean = toBool(evalRaw(node, ctx))

    private fun evalRaw(node: LogicAstNode, ctx: LogicContext): Any = when (node) {
        is LogicAstNode.Literal -> node.value
        is LogicAstNode.Identifier -> resolveVar(node.name, ctx)
        is LogicAstNode.UnaryNot -> !toBool(evalRaw(node.operand, ctx))
        is LogicAstNode.Binary -> {
            when (node.op) {
                "and" -> toBool(evalRaw(node.left, ctx)) && toBool(evalRaw(node.right, ctx))
                "or" -> toBool(evalRaw(node.left, ctx)) || toBool(evalRaw(node.right, ctx))
                "==" -> {
                    val l = evalRaw(node.left, ctx)
                    val r = evalRaw(node.right, ctx)
                    if (l is Boolean || r is Boolean) toBool(l) == toBool(r) else toNum(l) == toNum(r)
                }
                "!=" -> {
                    val l = evalRaw(node.left, ctx)
                    val r = evalRaw(node.right, ctx)
                    if (l is Boolean || r is Boolean) toBool(l) != toBool(r) else toNum(l) != toNum(r)
                }
                ">" -> toNum(evalRaw(node.left, ctx)) > toNum(evalRaw(node.right, ctx))
                "<" -> toNum(evalRaw(node.left, ctx)) < toNum(evalRaw(node.right, ctx))
                ">=" -> toNum(evalRaw(node.left, ctx)) >= toNum(evalRaw(node.right, ctx))
                "<=" -> toNum(evalRaw(node.left, ctx)) <= toNum(evalRaw(node.right, ctx))
                else -> false
            }
        }
    }

    fun evaluateWithTrace(node: LogicAstNode, ctx: LogicContext): LogicTraceNode = when (node) {
        is LogicAstNode.Literal -> {
            val s = node.value.toString()
            LogicTraceNode("ثابت", s, if (node.value is Boolean) node.value else null)
        }
        is LogicAstNode.Identifier -> {
            val v = resolveVar(node.name, ctx)
            LogicTraceNode(node.name, if (v is Float) v.toInt().toString() else v.toString(), if (v is Boolean) v else null)
        }
        is LogicAstNode.UnaryNot -> {
            val child = evaluateWithTrace(node.operand, ctx)
            val res = !toBool(evalRaw(node.operand, ctx))
            LogicTraceNode("NOT", res.toString(), res, listOf(child))
        }
        is LogicAstNode.Binary -> {
            val lTrace = evaluateWithTrace(node.left, ctx)
            val rTrace = evaluateWithTrace(node.right, ctx)
            val res = toBool(evalRaw(node, ctx))
            LogicTraceNode(node.op.uppercase(), res.toString(), res, listOf(lTrace, rTrace))
        }
    }
}
