from django.contrib.auth.models import Group, User
from django.test import TestCase
from rest_framework.test import APIClient

from apps.gastos.models import CategoriaGasto
from config.permissions import GRUPO_ADMIN, GRUPO_OPERADOR


class GastosAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user('admin_gastos', password='test')
        self.admin.groups.add(Group.objects.create(name=GRUPO_ADMIN))
        self.operador = User.objects.create_user('operador_gastos', password='test')
        self.operador.groups.add(Group.objects.create(name=GRUPO_OPERADOR))

    def test_administrador_puede_crear_categoria_desde_el_backend(self):
        self.client.force_authenticate(user=self.admin)
        respuesta = self.client.post('/api/gastos/categorias-gastos/', {
            'nombre': '  Transporte  ',
            'descripcion': 'Traslado de animales',
        }, format='json')
        self.assertEqual(respuesta.status_code, 201)
        categoria = CategoriaGasto.objects.get()
        self.assertEqual(categoria.nombre, 'Transporte')

    def test_operador_no_puede_crear_categoria(self):
        self.client.force_authenticate(user=self.operador)
        respuesta = self.client.post('/api/gastos/categorias-gastos/', {
            'nombre': 'Nueva categoría',
        }, format='json')
        self.assertEqual(respuesta.status_code, 403)

    def test_categoria_rechaza_nombre_duplicado_sin_distincion_mayusculas(self):
        CategoriaGasto.objects.create(nombre='Alimentación')
        self.client.force_authenticate(user=self.admin)
        respuesta = self.client.post('/api/gastos/categorias-gastos/', {
            'nombre': 'alimentación',
        }, format='json')
        self.assertEqual(respuesta.status_code, 400)

    def test_gasto_rechaza_monto_cero(self):
        categoria = CategoriaGasto.objects.create(nombre='Servicios')
        self.client.force_authenticate(user=self.admin)
        respuesta = self.client.post('/api/gastos/gastos/', {
            'categoria': categoria.pk,
            'fecha': '2026-12-22',
            'nombre': 'Electricidad',
            'monto': '0.00',
        }, format='json')
        self.assertEqual(respuesta.status_code, 400)
