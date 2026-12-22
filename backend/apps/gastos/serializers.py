from rest_framework import serializers
from .models import CategoriaGasto, Gasto
from decimal import Decimal


class CategoriaGastoSerializer(serializers.ModelSerializer):
    class Meta:
        model = CategoriaGasto
        fields = '__all__'

    def validate_nombre(self, value):
        nombre = value.strip()
        if not nombre:
            raise serializers.ValidationError("El nombre no puede estar vacío.")

        queryset = CategoriaGasto.objects.filter(nombre__iexact=nombre)
        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError("Ya existe una categoría con este nombre.")
        return nombre


class GastoSerializer(serializers.ModelSerializer):
    categoria_nombre = serializers.ReadOnlyField(source='categoria.nombre')
    lote_codigo = serializers.ReadOnlyField(source='lote.codigo')

    class Meta:
        model = Gasto
        fields = '__all__'

    def validate_nombre(self, value):
        nombre = value.strip()
        if not nombre:
            raise serializers.ValidationError("El nombre no puede estar vacío.")
        return nombre

    def validate_monto(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError("El monto debe ser mayor que cero.")
        return value