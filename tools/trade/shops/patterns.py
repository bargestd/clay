"""The hung clothes' patterns (19 Dec 2026), read by garment pictures (garmenttex.py) and the cloth simulation (garments.py).

A garment: half its outline (x from the middle out, z up, the neck's side at 0, metres), each stretch marked 's' a seam or 'o'
open (neck, cuffs, hem), where it hangs from, and what it is made of and trimmed with.
"""
TEE = [((0, -0.10), 'o'), ((0.05, -0.085), 'o'), ((0.085, 0.0), 's'), ((0.22, -0.045), 's'), ((0.36, -0.2), 'o'), ((0.295, -0.285), 's'), ((0.25, -0.22), 's'), ((0.262, -0.72), 'o'), ((0, -0.725), 'o')]
LONG = [((0, -0.07), 'o'), ((0.05, -0.06), 'o'), ((0.08, 0.0), 's'), ((0.23, -0.05), 's'), ((0.36, -0.62), 'o'), ((0.275, -0.64), 's'), ((0.245, -0.24), 's'), ((0.26, -0.76), 'o'), ((0, -0.79), 'o')]
DRESS = [((0, -0.16), 'o'), ((0.07, -0.12), 'o'), ((0.095, 0.0), 's'), ((0.185, -0.04), 's'), ((0.255, -0.15), 'o'), ((0.205, -0.21), 's'), ((0.185, -0.19), 's'), ((0.165, -0.42), 's'), ((0.36, -1.05), 'o'), ((0, -1.1), 'o')]
KIDS = [((0, -0.08), 'o'), ((0.05, -0.06), 'o'), ((0.07, 0.0), 's'), ((0.13, -0.02), 's'), ((0.185, -0.08), 'o'), ((0.145, -0.13), 's'), ((0.13, -0.12), 's'), ((0.125, -0.26), 's'), ((0.3, -0.6), 'o'), ((0, -0.64), 'o')]
KABA = [((0, -0.13), 'o'), ((0.09, -0.08), 'o'), ((0.125, 0.0), 's'), ((0.2, -0.03), 's'), ((0.38, -0.2), 'o'), ((0.3, -0.33), 's'), ((0.215, -0.2), 's'), ((0.185, -0.4), 's'), ((0.3, -0.64), 'o'), ((0, -0.68), 'o')]
SMOCK = [((0, -0.15), 'o'), ((0.04, -0.12), 'o'), ((0.085, 0.0), 's'), ((0.25, -0.03), 's'), ((0.43, -0.24), 'o'), ((0.35, -0.4), 's'), ((0.29, -0.3), 's'), ((0.36, -0.86), 'o'), ((0, -0.89), 'o')]
TROUSERS = [((0, 0.0), 'o'), ((0.2, 0.0), 's'), ((0.245, -0.28), 's'), ((0.215, -1.04), 'o'), ((0.07, -1.05), 's'), ((0.02, -0.34), 's'), ((0, -0.31), 'x')]
SHORTS = [((0, 0.0), 'o'), ((0.2, 0.0), 's'), ((0.255, -0.5), 'o'), ((0.05, -0.53), 's'), ((0.015, -0.3), 's'), ((0, -0.28), 'x')]
SKIRT = [((0, 0.0), 'o'), ((0.18, 0.0), 's'), ((0.4, -0.78), 'o'), ((0, -0.84), 'o')]
VEST = [((0, -0.14), 'o'), ((0.06, -0.12), 'o'), ((0.075, 0.0), 's'), ((0.13, -0.01), 'o'), ((0.16, -0.2), 'o'), ((0.22, -0.25), 's'), ((0.235, -0.72), 'o'), ((0, -0.73), 'o')]

# name: outline, hung by ('hanger' or 'clips'), cloth ('wax3' ...), trim
GARMENTS = {
    'tee-red': (TEE, 'hanger', 'plain3', {'print': 'ACCRA 57', 'ink': '#f6f2e8'}),
    'tee-black': (TEE, 'hanger', 'plain2', {'print': 'chale', 'ink': '#f2c21a'}),
    'tee-white': (TEE, 'hanger', 'plain1', {'print': 'OSU', 'ink': '#1f4fa3'}),
    'polo': (TEE, 'hanger', 'plain7', {'collar': '#f4f2ec', 'placket': 0.14}),
    'polo-stripe': (TEE, 'hanger', 'plain5', {'collar': '#14284f', 'placket': 0.14, 'stripes': '#14284f'}),
    'jersey': (TEE, 'hanger', 'plain1', {'stripes': '#c3201f', 'num': '10', 'ink': '#1b1a1c'}),
    'shirt-white': (LONG, 'hanger', 'plain11', {'collar': '#b9d4ea', 'placket': 0.8, 'pocket': True}),
    'shirt-check': (LONG, 'hanger', 'own6', {'collar': '#e9efe6', 'placket': 0.8, 'pocket': True}),
    'shirt-wax': (TEE, 'hanger', 'wax4', {'collar': '#1f2f7a', 'placket': 0.8}),
    'shirt-wax2': (TEE, 'hanger', 'wax13', {'collar': '#8a1538', 'placket': 0.8}),
    'dress-wax': (DRESS, 'hanger', 'wax1', {'waist': '#1d1a1a'}),
    'dress-wax2': (DRESS, 'hanger', 'wax9', {'waist': '#b3201c'}),
    'dress-plain': (DRESS, 'hanger', 'plain9', {'waist': '#6d0f2b'}),
    'kaba': (KABA, 'hanger', 'wax3', {'waist': '#f2c21a'}),
    'kaba2': (KABA, 'hanger', 'wax10', {'waist': '#f2c21a'}),
    'kids-dress': (KIDS, 'hanger', 'plain6', {'waist': '#ffffff'}),
    'kids-wax': (KIDS, 'hanger', 'wax0', {'waist': '#f4ead0'}),
    'smock': (SMOCK, 'hanger', 'plain12', {'strips': ['#1b1a1c', '#f6f2e8', '#14284f']}),
    'vest': (VEST, 'hanger', 'plain1', {}),
    'jeans': (TROUSERS, 'clips', 'own1', {'band': '#24425f', 'fly': True}),
    'jeans-dark': (TROUSERS, 'clips', 'own4', {'band': '#10161f', 'fly': True}),
    'trousers': (TROUSERS, 'clips', 'plain13', {'band': '#2d3036', 'fly': True}),
    'khaki': (TROUSERS, 'clips', 'plain12', {'band': '#a8966f', 'fly': True}),
    'shorts': (SHORTS, 'clips', 'plain4', {'band': '#f6f2e8'}),
    'skirt-wax': (SKIRT, 'clips', 'wax12', {'band': '#14284f'}),
}
X0, X1, Z0, Z1 = -0.5, 0.5, -1.15, 0.05          # the pattern's picture: metres across and up
