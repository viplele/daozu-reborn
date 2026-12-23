// 世界补全层 wilds（由 tower-royale 源码 + src/wild/wildcore.js 机械转换生成；THREE/GLTFLoader 由调用方注入）
function makeUtilsCache(T) {
const {mergeGeometries} = (() => {
const {
	BufferAttribute,
	BufferGeometry,
	Float32BufferAttribute,
	InstancedBufferAttribute,
	InterleavedBuffer,
	InterleavedBufferAttribute,
	MathUtils,
	TriangleFanDrawMode,
	TriangleStripDrawMode,
	TrianglesDrawMode,
	Vector3,
} = T;

/**
 * @module BufferGeometryUtils
 * @three_import import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
 */

/**
 * Computes vertex tangents using the MikkTSpace algorithm. MikkTSpace generates the same tangents consistently,
 * and is used in most modelling tools and normal map bakers. Use MikkTSpace for materials with normal maps,
 * because inconsistent tangents may lead to subtle visual issues in the normal map, particularly around mirrored
 * UV seams.
 *
 * In comparison to this method, {@link BufferGeometry#computeTangents} (a custom algorithm) generates tangents that
 * probably will not match the tangents in other software. The custom algorithm is sufficient for general use with a
 * custom material, and may be faster than MikkTSpace.
 *
 * Returns the original BufferGeometry. Indexed geometries will be de-indexed. Requires position, normal, and uv attributes.
 * Tangents are stored like the normals: normalized Int8 or Int16 when the normals are, Float32 otherwise.
 *
 * @param {BufferGeometry} geometry - The geometry to compute tangents for.
 * @param {Object} MikkTSpace - Instance of `examples/jsm/libs/mikktspace.module.js`, or `mikktspace` npm package.
 * The bundled JavaScript implementation is ready immediately. Await `MikkTSpace.ready` before using a WebAssembly implementation.
 * @param {boolean} [negateSign=true] - Whether to negate the sign component (.w) of each tangent.
 * Required for normal map conventions in some formats, including glTF.
 * @return {BufferGeometry} The updated geometry.
 */
function computeMikkTSpaceTangents( geometry, MikkTSpace, negateSign = true ) {

	if ( ! MikkTSpace || ! MikkTSpace.isReady ) {

		throw new Error( 'THREE.BufferGeometryUtils: Initialized MikkTSpace library required.' );

	}

	if ( ! geometry.hasAttribute( 'position' ) || ! geometry.hasAttribute( 'normal' ) || ! geometry.hasAttribute( 'uv' ) ) {

		throw new Error( 'THREE.BufferGeometryUtils: Tangents require "position", "normal", and "uv" attributes.' );

	}

	function getAttributeArray( attribute ) {

		if ( attribute.normalized || attribute.isInterleavedBufferAttribute ) {

			const dstArray = new Float32Array( attribute.count * attribute.itemSize );

			for ( let i = 0, j = 0; i < attribute.count; i ++ ) {

				dstArray[ j ++ ] = attribute.getX( i );
				dstArray[ j ++ ] = attribute.getY( i );

				if ( attribute.itemSize > 2 ) {

					dstArray[ j ++ ] = attribute.getZ( i );

				}

			}

			return dstArray;

		}

		if ( attribute.array instanceof Float32Array ) {

			return attribute.array;

		}

		return new Float32Array( attribute.array );

	}

	// MikkTSpace algorithm requires non-indexed input.

	const _geometry = geometry.index ? geometry.toNonIndexed() : geometry;

	// Compute vertex tangents.

	const tangents = MikkTSpace.generateTangents(

		getAttributeArray( _geometry.attributes.position ),
		getAttributeArray( _geometry.attributes.normal ),
		getAttributeArray( _geometry.attributes.uv )

	);

	// Texture coordinate convention of glTF differs from the apparent
	// default of the MikkTSpace library; .w component must be flipped.

	if ( negateSign ) {

		for ( let i = 3; i < tangents.length; i += 4 ) {

			tangents[ i ] *= - 1;

		}

	}

	//

	// Quantized normals get tangents of the same precision.

	const normal = _geometry.attributes.normal;
	const normalArray = normal.array;

	if ( normal.normalized && ( normalArray instanceof Int8Array || normalArray instanceof Int16Array ) ) {

		const quantized = new normalArray.constructor( tangents.length );

		for ( let i = 0; i < tangents.length; i ++ ) {

			quantized[ i ] = MathUtils.normalize( tangents[ i ], quantized );

		}

		_geometry.setAttribute( 'tangent', new BufferAttribute( quantized, 4, true ) );

	} else {

		_geometry.setAttribute( 'tangent', new BufferAttribute( tangents, 4 ) );

	}

	if ( geometry !== _geometry ) {

		geometry.copy( _geometry );

	}

	return geometry;

}

/**
 * Merges a set of geometries into a single instance. All geometries must have compatible attributes.
 *
 * @param {Array<BufferGeometry>} geometries - The geometries to merge.
 * @param {boolean} [useGroups=false] - Whether to use groups or not.
 * @return {?BufferGeometry} The merged geometry. Returns `null` if the merge does not succeed.
 */
function mergeGeometries( geometries, useGroups = false ) {

	const isIndexed = geometries[ 0 ].index !== null;

	const attributesUsed = new Set( Object.keys( geometries[ 0 ].attributes ) );
	const morphAttributesUsed = new Set( Object.keys( geometries[ 0 ].morphAttributes ) );

	const attributes = {};
	const morphAttributes = {};

	const morphTargetsRelative = geometries[ 0 ].morphTargetsRelative;

	const mergedGeometry = new BufferGeometry();
	mergedGeometry.morphTargetsRelative = morphTargetsRelative;

	let offset = 0;

	for ( let i = 0; i < geometries.length; ++ i ) {

		const geometry = geometries[ i ];
		let attributesCount = 0;
		let morphAttributesCount = 0;

		// ensure that all geometries are indexed, or none

		if ( isIndexed !== ( geometry.index !== null ) ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.' );
			return null;

		}

		// gather attributes, exit early if they're different

		for ( const name in geometry.attributes ) {

			if ( ! attributesUsed.has( name ) ) {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. All geometries must have compatible attributes; make sure "' + name + '" attribute exists among all geometries, or in none of them.' );
				return null;

			}

			if ( attributes[ name ] === undefined ) attributes[ name ] = [];

			attributes[ name ].push( geometry.attributes[ name ] );

			attributesCount ++;

		}

		// ensure geometries have the same number of attributes

		if ( attributesCount !== attributesUsed.size ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. Make sure all geometries have the same number of attributes.' );
			return null;

		}

		// gather morph attributes, exit early if they're different

		if ( morphTargetsRelative !== geometry.morphTargetsRelative ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. .morphTargetsRelative must be consistent throughout all geometries.' );
			return null;

		}

		for ( const name in geometry.morphAttributes ) {

			if ( ! morphAttributesUsed.has( name ) ) {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '.  .morphAttributes must be consistent throughout all geometries.' );
				return null;

			}

			if ( geometry.morphAttributes[ name ].length !== geometries[ 0 ].morphAttributes[ name ].length ) {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. All geometries must have the same number of morph targets for the "' + name + '" morph attribute.' );
				return null;

			}

			if ( morphAttributes[ name ] === undefined ) morphAttributes[ name ] = [];

			morphAttributes[ name ].push( geometry.morphAttributes[ name ] );

			morphAttributesCount ++;

		}

		// ensure geometries have the same number of morph attributes

		if ( morphAttributesCount !== morphAttributesUsed.size ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. Make sure all geometries have the same number of morph attributes.' );
			return null;

		}

		if ( useGroups ) {

			let count;

			if ( isIndexed ) {

				count = geometry.index.count;

			} else if ( geometry.attributes.position !== undefined ) {

				count = geometry.attributes.position.count;

			} else {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. The geometry must have either an index or a position attribute' );
				return null;

			}

			mergedGeometry.addGroup( offset, count, i );

			offset += count;

		}

	}

	// merge indices

	if ( isIndexed ) {

		let indexOffset = 0;
		const mergedIndex = [];

		for ( let i = 0; i < geometries.length; ++ i ) {

			const index = geometries[ i ].index;

			for ( let j = 0; j < index.count; ++ j ) {

				mergedIndex.push( index.getX( j ) + indexOffset );

			}

			indexOffset += geometries[ i ].attributes.position.count;

		}

		mergedGeometry.setIndex( mergedIndex );

	}

	// merge attributes

	for ( const name in attributes ) {

		const mergedAttribute = mergeAttributes( attributes[ name ] );

		if ( ! mergedAttribute ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed while trying to merge the ' + name + ' attribute.' );
			return null;

		}

		mergedGeometry.setAttribute( name, mergedAttribute );

	}

	// merge morph attributes

	for ( const name in morphAttributes ) {

		const numMorphTargets = morphAttributes[ name ][ 0 ].length;
		if ( numMorphTargets === 0 ) continue;

		mergedGeometry.morphAttributes = mergedGeometry.morphAttributes || {};
		mergedGeometry.morphAttributes[ name ] = [];

		for ( let i = 0; i < numMorphTargets; ++ i ) {

			const morphAttributesToMerge = [];

			for ( let j = 0; j < morphAttributes[ name ].length; ++ j ) {

				morphAttributesToMerge.push( morphAttributes[ name ][ j ][ i ] );

			}

			const mergedMorphAttribute = mergeAttributes( morphAttributesToMerge );

			if ( ! mergedMorphAttribute ) {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed while trying to merge the ' + name + ' morphAttribute.' );
				return null;

			}

			mergedGeometry.morphAttributes[ name ].push( mergedMorphAttribute );

		}

	}

	return mergedGeometry;

}

/**
 * Merges a set of attributes into a single instance. All attributes must have compatible properties and types.
 * Instances of {@link InterleavedBufferAttribute} are not supported.
 *
 * @param {Array<BufferAttribute>} attributes - The attributes to merge.
 * @return {?BufferAttribute} The merged attribute. Returns `null` if the merge does not succeed.
 */
function mergeAttributes( attributes ) {

	let TypedArray;
	let itemSize;
	let normalized;
	let gpuType = - 1;
	let arrayLength = 0;

	for ( let i = 0; i < attributes.length; ++ i ) {

		const attribute = attributes[ i ];

		if ( TypedArray === undefined ) TypedArray = attribute.array.constructor;
		if ( TypedArray !== attribute.array.constructor ) {

			console.error( 'THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.' );
			return null;

		}

		if ( itemSize === undefined ) itemSize = attribute.itemSize;
		if ( itemSize !== attribute.itemSize ) {

			console.error( 'THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.' );
			return null;

		}

		if ( normalized === undefined ) normalized = attribute.normalized;
		if ( normalized !== attribute.normalized ) {

			console.error( 'THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.' );
			return null;

		}

		if ( gpuType === - 1 ) gpuType = attribute.gpuType;
		if ( gpuType !== attribute.gpuType ) {

			console.error( 'THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes.' );
			return null;

		}

		arrayLength += attribute.count * itemSize;

	}

	const array = new TypedArray( arrayLength );
	const result = new BufferAttribute( array, itemSize, normalized );
	let offset = 0;

	for ( let i = 0; i < attributes.length; ++ i ) {

		const attribute = attributes[ i ];
		if ( attribute.isInterleavedBufferAttribute ) {

			const tupleOffset = offset / itemSize;
			for ( let j = 0, l = attribute.count; j < l; j ++ ) {

				for ( let c = 0; c < itemSize; c ++ ) {

					const value = attribute.getComponent( j, c );
					result.setComponent( j + tupleOffset, c, value );

				}

			}

		} else {

			array.set( attribute.array, offset );

		}

		offset += attribute.count * itemSize;

	}

	if ( gpuType !== undefined ) {

		result.gpuType = gpuType;

	}

	return result;

}

/**
 * Performs a deep clone of the given buffer attribute.
 *
 * @param {BufferAttribute} attribute - The attribute to clone.
 * @return {BufferAttribute} The cloned attribute.
 */
function deepCloneAttribute( attribute ) {

	if ( attribute.isInstancedInterleavedBufferAttribute || attribute.isInterleavedBufferAttribute ) {

		return deinterleaveAttribute( attribute );

	}

	if ( attribute.isInstancedBufferAttribute ) {

		return new InstancedBufferAttribute().copy( attribute );

	}

	return new BufferAttribute().copy( attribute );

}

/**
 * Interleaves a set of attributes and returns a new array of corresponding attributes that share a
 * single {@link InterleavedBuffer} instance. All attributes must have compatible types.
 *
 * @param {Array<BufferAttribute>} attributes - The attributes to interleave.
 * @return {?Array<InterleavedBufferAttribute>} An array of interleaved attributes. If interleave does not succeed, the method returns `null`.
 */
function interleaveAttributes( attributes ) {

	// Interleaves the provided attributes into an InterleavedBuffer and returns
	// a set of InterleavedBufferAttributes for each attribute
	let TypedArray;
	let arrayLength = 0;
	let stride = 0;

	// calculate the length and type of the interleavedBuffer
	for ( let i = 0, l = attributes.length; i < l; ++ i ) {

		const attribute = attributes[ i ];

		if ( TypedArray === undefined ) TypedArray = attribute.array.constructor;
		if ( TypedArray !== attribute.array.constructor ) {

			console.error( 'AttributeBuffers of different types cannot be interleaved' );
			return null;

		}

		arrayLength += attribute.array.length;
		stride += attribute.itemSize;

	}

	// Create the set of buffer attributes
	const interleavedBuffer = new InterleavedBuffer( new TypedArray( arrayLength ), stride );
	let offset = 0;
	const res = [];
	const getters = [ 'getX', 'getY', 'getZ', 'getW' ];
	const setters = [ 'setX', 'setY', 'setZ', 'setW' ];

	for ( let j = 0, l = attributes.length; j < l; j ++ ) {

		const attribute = attributes[ j ];
		const itemSize = attribute.itemSize;
		const count = attribute.count;
		const iba = new InterleavedBufferAttribute( interleavedBuffer, itemSize, offset, attribute.normalized );
		res.push( iba );

		offset += itemSize;

		// Move the data for each attribute into the new interleavedBuffer
		// at the appropriate offset
		for ( let c = 0; c < count; c ++ ) {

			for ( let k = 0; k < itemSize; k ++ ) {

				iba[ setters[ k ] ]( c, attribute[ getters[ k ] ]( c ) );

			}

		}

	}

	return res;

}

/**
 * Returns a new, non-interleaved version of the given attribute.
 *
 * @param {InterleavedBufferAttribute} attribute - The interleaved attribute.
 * @return {BufferAttribute} The non-interleaved attribute.
 */
function deinterleaveAttribute( attribute ) {

	const cons = attribute.data.array.constructor;
	const count = attribute.count;
	const itemSize = attribute.itemSize;
	const normalized = attribute.normalized;

	const array = new cons( count * itemSize );
	let newAttribute;
	if ( attribute.isInstancedInterleavedBufferAttribute ) {

		newAttribute = new InstancedBufferAttribute( array, itemSize, normalized, attribute.meshPerAttribute );

	} else {

		newAttribute = new BufferAttribute( array, itemSize, normalized );

	}

	for ( let i = 0; i < count; i ++ ) {

		newAttribute.setX( i, attribute.getX( i ) );

		if ( itemSize >= 2 ) {

			newAttribute.setY( i, attribute.getY( i ) );

		}

		if ( itemSize >= 3 ) {

			newAttribute.setZ( i, attribute.getZ( i ) );

		}

		if ( itemSize >= 4 ) {

			newAttribute.setW( i, attribute.getW( i ) );

		}

	}

	return newAttribute;

}

/**
 * Deinterleaves all attributes on the given geometry.
 *
 * @param {BufferGeometry} geometry - The geometry to deinterleave.
 */
function deinterleaveGeometry( geometry ) {

	const attributes = geometry.attributes;
	const morphAttributes = geometry.morphAttributes;
	const attrMap = new Map();

	for ( const key in attributes ) {

		const attr = attributes[ key ];
		if ( attr.isInterleavedBufferAttribute ) {

			if ( ! attrMap.has( attr ) ) {

				attrMap.set( attr, deinterleaveAttribute( attr ) );

			}

			attributes[ key ] = attrMap.get( attr );

		}

	}

	for ( const key in morphAttributes ) {

		const morphAttribute = morphAttributes[ key ];

		for ( let i = 0, l = morphAttribute.length; i < l; i ++ ) {

			const attr = morphAttribute[ i ];
			if ( attr.isInterleavedBufferAttribute ) {

				if ( ! attrMap.has( attr ) ) {

					attrMap.set( attr, deinterleaveAttribute( attr ) );

				}

				morphAttribute[ i ] = attrMap.get( attr );

			}

		}

	}

}

/**
 * Returns the amount of bytes used by all attributes to represent the geometry.
 *
 * @param {BufferGeometry} geometry - The geometry.
 * @return {number} The estimate bytes used.
 */
function estimateBytesUsed( geometry ) {

	// Return the estimated memory used by this geometry in bytes
	// Calculate using itemSize, count, and BYTES_PER_ELEMENT to account
	// for InterleavedBufferAttributes.
	let mem = 0;
	for ( const name in geometry.attributes ) {

		const attr = geometry.getAttribute( name );
		mem += attr.count * attr.itemSize * attr.array.BYTES_PER_ELEMENT;

	}

	const indices = geometry.getIndex();
	mem += indices ? indices.count * indices.itemSize * indices.array.BYTES_PER_ELEMENT : 0;
	return mem;

}

/**
 * Returns a new geometry with vertices for which all similar vertex attributes (within tolerance) are merged.
 *
 * @param {BufferGeometry} geometry - The geometry to merge vertices for.
 * @param {number} [tolerance=1e-4] - The tolerance value.
 * @return {BufferGeometry} - The new geometry with merged vertices.
 */
function mergeVertices( geometry, tolerance = 1e-4 ) {

	tolerance = Math.max( tolerance, Number.EPSILON );

	// Generate an index buffer if the geometry doesn't have one, or optimize it
	// if it's already available.
	const hashToIndex = {};
	const indices = geometry.getIndex();
	const positions = geometry.getAttribute( 'position' );
	const vertexCount = indices ? indices.count : positions.count;

	// next value for triangle indices
	let nextIndex = 0;

	// attributes and new attribute arrays
	const attributeNames = Object.keys( geometry.attributes );
	const sourceIndices = [];
	const buffers = new Map();
	const newIndices = [];
	const getters = [ 'getX', 'getY', 'getZ', 'getW' ];

	// convert the error tolerance to an amount of decimal places to truncate to
	const halfTolerance = tolerance * 0.5;
	const exponent = Math.log10( 1 / tolerance );
	const hashMultiplier = Math.pow( 10, exponent );
	const hashAdditive = halfTolerance * hashMultiplier;
	for ( let i = 0; i < vertexCount; i ++ ) {

		const index = indices ? indices.getX( i ) : i;

		// Generate a hash for the vertex attributes at the current index 'i'
		let hash = '';
		for ( let j = 0, l = attributeNames.length; j < l; j ++ ) {

			const name = attributeNames[ j ];
			const attribute = geometry.getAttribute( name );
			const itemSize = attribute.itemSize;

			for ( let k = 0; k < itemSize; k ++ ) {

				// Math.trunc() preserves the full Number range, ~~ would wrap to int32
				hash += `${ Math.trunc( attribute[ getters[ k ] ]( index ) * hashMultiplier + hashAdditive ) },`;

			}

		}

		// Add another reference to the vertex if it's already
		// used by another index
		if ( hash in hashToIndex ) {

			newIndices.push( hashToIndex[ hash ] );

		} else {

			sourceIndices.push( index );

			hashToIndex[ hash ] = nextIndex;
			newIndices.push( nextIndex );
			nextIndex ++;

		}

	}

	// generate result BufferGeometry
	const result = geometry.clone();
	for ( const name in geometry.attributes ) {

		result.setAttribute( name, remapAttribute( geometry.attributes[ name ], sourceIndices, buffers ) );

	}

	for ( const name in geometry.morphAttributes ) {

		result.morphAttributes[ name ] = geometry.morphAttributes[ name ].map( attribute => remapAttribute( attribute, sourceIndices, buffers ) );

	}

	// indices

	result.setIndex( newIndices );

	return result;

}

/**
 * Converts the given geometry to the `TrianglesDrawMode` draw mode, which
 * corresponds to the `gl.TRIANGLES` primitive in WebGL. The conversion only
 * rewrites the index, so the geometry is modified in place and returned.
 *
 * @param {BufferGeometry} geometry - The geometry to convert.
 * @param {number} drawMode - The current draw mode.
 * @return {BufferGeometry} The converted geometry using `TrianglesDrawMode`.
 */
function toTrianglesDrawMode( geometry, drawMode ) {

	if ( drawMode === TrianglesDrawMode ) {

		console.warn( 'THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles.' );
		return geometry;

	}

	if ( drawMode === TriangleFanDrawMode || drawMode === TriangleStripDrawMode ) {

		let index = geometry.getIndex();

		// generate index if not present

		if ( index === null ) {

			const indices = [];

			const position = geometry.getAttribute( 'position' );

			if ( position !== undefined ) {

				for ( let i = 0; i < position.count; i ++ ) {

					indices.push( i );

				}

				geometry.setIndex( indices );
				index = geometry.getIndex();

			} else {

				console.error( 'THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible.' );
				return geometry;

			}

		}

		//

		const numberOfTriangles = index.count - 2;
		const newIndices = [];

		if ( drawMode === TriangleFanDrawMode ) {

			// gl.TRIANGLE_FAN

			for ( let i = 1; i <= numberOfTriangles; i ++ ) {

				newIndices.push( index.getX( 0 ) );
				newIndices.push( index.getX( i ) );
				newIndices.push( index.getX( i + 1 ) );

			}

		} else {

			// gl.TRIANGLE_STRIP

			for ( let i = 0; i < numberOfTriangles; i ++ ) {

				if ( i % 2 === 0 ) {

					newIndices.push( index.getX( i ) );
					newIndices.push( index.getX( i + 1 ) );
					newIndices.push( index.getX( i + 2 ) );

				} else {

					newIndices.push( index.getX( i + 2 ) );
					newIndices.push( index.getX( i + 1 ) );
					newIndices.push( index.getX( i ) );

				}

			}

		}

		if ( ( newIndices.length / 3 ) !== numberOfTriangles ) {

			console.error( 'THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.' );

		}

		// updated indices

		geometry.setIndex( newIndices );
		geometry.clearGroups();

		return geometry;

	} else {

		console.error( 'THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:', drawMode );
		return geometry;

	}

}

/**
 * Calculates the morphed attributes of a morphed/skinned BufferGeometry.
 *
 * Helpful for Raytracing or Decals (i.e. a `DecalGeometry` applied to a morphed Object with a `BufferGeometry`
 * will use the original `BufferGeometry`, not the morphed/skinned one, generating an incorrect result.
 * Using this function to create a shadow `Object3`D the `DecalGeometry` can be correctly generated).
 *
 * @param {Mesh|Line|Points} object - The 3D object to compute morph attributes for.
 * @return {Object} An object with original position/normal attributes and morphed ones.
 */
function computeMorphedAttributes( object ) {

	const _vA = new Vector3();
	const _vB = new Vector3();
	const _vC = new Vector3();

	const _tempA = new Vector3();
	const _tempB = new Vector3();
	const _tempC = new Vector3();

	const _morphA = new Vector3();
	const _morphB = new Vector3();
	const _morphC = new Vector3();

	function _calculateMorphedAttributeData(
		object,
		attribute,
		morphAttribute,
		morphTargetsRelative,
		a,
		b,
		c,
		modifiedAttributeArray
	) {

		_vA.fromBufferAttribute( attribute, a );
		_vB.fromBufferAttribute( attribute, b );
		_vC.fromBufferAttribute( attribute, c );

		const morphInfluences = object.morphTargetInfluences;

		if ( morphAttribute && morphInfluences ) {

			_morphA.set( 0, 0, 0 );
			_morphB.set( 0, 0, 0 );
			_morphC.set( 0, 0, 0 );

			for ( let i = 0, il = morphAttribute.length; i < il; i ++ ) {

				const influence = morphInfluences[ i ];
				const morph = morphAttribute[ i ];

				if ( influence === 0 ) continue;

				_tempA.fromBufferAttribute( morph, a );
				_tempB.fromBufferAttribute( morph, b );
				_tempC.fromBufferAttribute( morph, c );

				if ( morphTargetsRelative ) {

					_morphA.addScaledVector( _tempA, influence );
					_morphB.addScaledVector( _tempB, influence );
					_morphC.addScaledVector( _tempC, influence );

				} else {

					_morphA.addScaledVector( _tempA.sub( _vA ), influence );
					_morphB.addScaledVector( _tempB.sub( _vB ), influence );
					_morphC.addScaledVector( _tempC.sub( _vC ), influence );

				}

			}

			_vA.add( _morphA );
			_vB.add( _morphB );
			_vC.add( _morphC );

		}

		if ( object.isSkinnedMesh ) {

			object.applyBoneTransform( a, _vA );
			object.applyBoneTransform( b, _vB );
			object.applyBoneTransform( c, _vC );

		}

		modifiedAttributeArray[ a * 3 + 0 ] = _vA.x;
		modifiedAttributeArray[ a * 3 + 1 ] = _vA.y;
		modifiedAttributeArray[ a * 3 + 2 ] = _vA.z;
		modifiedAttributeArray[ b * 3 + 0 ] = _vB.x;
		modifiedAttributeArray[ b * 3 + 1 ] = _vB.y;
		modifiedAttributeArray[ b * 3 + 2 ] = _vB.z;
		modifiedAttributeArray[ c * 3 + 0 ] = _vC.x;
		modifiedAttributeArray[ c * 3 + 1 ] = _vC.y;
		modifiedAttributeArray[ c * 3 + 2 ] = _vC.z;

	}

	const geometry = object.geometry;
	const material = object.material;

	let a, b, c;
	const index = geometry.index;
	const positionAttribute = geometry.attributes.position;
	const morphPosition = geometry.morphAttributes.position;
	const morphTargetsRelative = geometry.morphTargetsRelative;
	const normalAttribute = geometry.attributes.normal;
	const morphNormal = geometry.morphAttributes.normal;

	const groups = geometry.groups;
	const drawRange = geometry.drawRange;
	let i, j, il, jl;
	let group;
	let start, end;

	const modifiedPosition = new Float32Array( positionAttribute.count * positionAttribute.itemSize );
	const modifiedNormal = new Float32Array( normalAttribute.count * normalAttribute.itemSize );

	if ( index !== null ) {

		// indexed buffer geometry

		if ( Array.isArray( material ) ) {

			for ( i = 0, il = groups.length; i < il; i ++ ) {

				group = groups[ i ];

				start = Math.max( group.start, drawRange.start );
				end = Math.min( ( group.start + group.count ), ( drawRange.start + drawRange.count ) );

				for ( j = start, jl = end; j < jl; j += 3 ) {

					a = index.getX( j );
					b = index.getX( j + 1 );
					c = index.getX( j + 2 );

					_calculateMorphedAttributeData(
						object,
						positionAttribute,
						morphPosition,
						morphTargetsRelative,
						a, b, c,
						modifiedPosition
					);

					_calculateMorphedAttributeData(
						object,
						normalAttribute,
						morphNormal,
						morphTargetsRelative,
						a, b, c,
						modifiedNormal
					);

				}

			}

		} else {

			start = Math.max( 0, drawRange.start );
			end = Math.min( index.count, ( drawRange.start + drawRange.count ) );

			for ( i = start, il = end; i < il; i += 3 ) {

				a = index.getX( i );
				b = index.getX( i + 1 );
				c = index.getX( i + 2 );

				_calculateMorphedAttributeData(
					object,
					positionAttribute,
					morphPosition,
					morphTargetsRelative,
					a, b, c,
					modifiedPosition
				);

				_calculateMorphedAttributeData(
					object,
					normalAttribute,
					morphNormal,
					morphTargetsRelative,
					a, b, c,
					modifiedNormal
				);

			}

		}

	} else {

		// non-indexed buffer geometry

		if ( Array.isArray( material ) ) {

			for ( i = 0, il = groups.length; i < il; i ++ ) {

				group = groups[ i ];

				start = Math.max( group.start, drawRange.start );
				end = Math.min( ( group.start + group.count ), ( drawRange.start + drawRange.count ) );

				for ( j = start, jl = end; j < jl; j += 3 ) {

					a = j;
					b = j + 1;
					c = j + 2;

					_calculateMorphedAttributeData(
						object,
						positionAttribute,
						morphPosition,
						morphTargetsRelative,
						a, b, c,
						modifiedPosition
					);

					_calculateMorphedAttributeData(
						object,
						normalAttribute,
						morphNormal,
						morphTargetsRelative,
						a, b, c,
						modifiedNormal
					);

				}

			}

		} else {

			start = Math.max( 0, drawRange.start );
			end = Math.min( positionAttribute.count, ( drawRange.start + drawRange.count ) );

			for ( i = start, il = end; i < il; i += 3 ) {

				a = i;
				b = i + 1;
				c = i + 2;

				_calculateMorphedAttributeData(
					object,
					positionAttribute,
					morphPosition,
					morphTargetsRelative,
					a, b, c,
					modifiedPosition
				);

				_calculateMorphedAttributeData(
					object,
					normalAttribute,
					morphNormal,
					morphTargetsRelative,
					a, b, c,
					modifiedNormal
				);

			}

		}

	}

	const morphedPositionAttribute = new Float32BufferAttribute( modifiedPosition, 3 );
	const morphedNormalAttribute = new Float32BufferAttribute( modifiedNormal, 3 );

	return {

		positionAttribute: positionAttribute,
		normalAttribute: normalAttribute,
		morphedPositionAttribute: morphedPositionAttribute,
		morphedNormalAttribute: morphedNormalAttribute

	};

}

/**
 * Merges the {@link BufferGeometry#groups} for the given geometry.
 *
 * @param {BufferGeometry} geometry - The geometry to modify.
 * @return {BufferGeometry} - The updated geometry
 */
function mergeGroups( geometry ) {

	if ( geometry.groups.length === 0 ) {

		console.warn( 'THREE.BufferGeometryUtils.mergeGroups(): No groups are defined. Nothing to merge.' );
		return geometry;

	}

	let groups = geometry.groups;

	// sort groups by material index

	groups = groups.sort( ( a, b ) => {

		if ( a.materialIndex !== b.materialIndex ) return a.materialIndex - b.materialIndex;

		return a.start - b.start;

	} );

	// create index for non-indexed geometries

	if ( geometry.getIndex() === null ) {

		const positionAttribute = geometry.getAttribute( 'position' );
		const indices = [];

		for ( let i = 0; i < positionAttribute.count; i += 3 ) {

			indices.push( i, i + 1, i + 2 );

		}

		geometry.setIndex( indices );

	}

	// sort index

	const index = geometry.getIndex();

	const newIndices = [];

	for ( let i = 0; i < groups.length; i ++ ) {

		const group = groups[ i ];

		if ( group.count === Infinity ) group.count = index.count - group.start;

		const groupStart = group.start;
		const groupLength = groupStart + group.count;

		for ( let j = groupStart; j < groupLength; j ++ ) {

			newIndices.push( index.getX( j ) );

		}

	}

	geometry.dispose(); // Required to force buffer recreation
	geometry.setIndex( newIndices );

	// update groups indices

	let start = 0;

	for ( let i = 0; i < groups.length; i ++ ) {

		const group = groups[ i ];

		group.start = start;
		start += group.count;

	}

	// merge groups

	let currentGroup = groups[ 0 ];

	geometry.groups = [ currentGroup ];

	for ( let i = 1; i < groups.length; i ++ ) {

		const group = groups[ i ];

		if ( currentGroup.materialIndex === group.materialIndex ) {

			currentGroup.count += group.count;

		} else {

			currentGroup = group;
			geometry.groups.push( currentGroup );

		}

	}

	return geometry;

}

/**
 * Modifies the supplied geometry if it is non-indexed, otherwise creates a new,
 * non-indexed geometry. Returns the geometry with smooth normals everywhere except
 * faces that meet at an angle greater than the crease angle.
 *
 * @param {BufferGeometry} geometry - The geometry to modify.
 * @param {number} [creaseAngle=Math.PI/3] - The crease angle in radians.
 * @return {BufferGeometry} - The updated geometry
 */
function toCreasedNormals( geometry, creaseAngle = Math.PI / 3 /* 60 degrees */ ) {

	// BufferGeometry.toNonIndexed() warns if the geometry is non-indexed
	// and returns the original geometry
	const resultGeometry = geometry.index ? geometry.toNonIndexed() : geometry;
	const posAttr = resultGeometry.attributes.position;
	const vertexCount = posAttr.count;

	let positions;

	if ( posAttr.isBufferAttribute === true && posAttr.itemSize === 3 && posAttr.normalized === false ) {

		positions = posAttr.array;

	} else {

		// flatten the position buffer so the math below operates on plain numbers
		positions = new Float64Array( vertexCount * 3 );

		for ( let i = 0; i < vertexCount; i ++ ) {

			positions[ 3 * i + 0 ] = posAttr.getX( i );
			positions[ 3 * i + 1 ] = posAttr.getY( i );
			positions[ 3 * i + 2 ] = posAttr.getZ( i );

		}

	}

	const creaseDot = Math.cos( creaseAngle );
	const hashMultiplier = ( 1 + 1e-10 ) * 1e2;
	const faceCount = vertexCount / 3;

	// compute the normal of each face
	const faceNormals = new Float64Array( faceCount * 3 );
	for ( let f = 0; f < faceCount; f ++ ) {

		const f9 = 9 * f;
		const ax = positions[ f9 + 0 ], ay = positions[ f9 + 1 ], az = positions[ f9 + 2 ];
		const bx = positions[ f9 + 3 ], by = positions[ f9 + 4 ], bz = positions[ f9 + 5 ];
		const cx = positions[ f9 + 6 ], cy = positions[ f9 + 7 ], cz = positions[ f9 + 8 ];

		const v1x = cx - bx, v1y = cy - by, v1z = cz - bz;
		const v2x = ax - bx, v2y = ay - by, v2z = az - bz;

		const nx = v1y * v2z - v1z * v2y;
		const ny = v1z * v2x - v1x * v2z;
		const nz = v1x * v2y - v1y * v2x;

		const invLength = 1 / ( Math.sqrt( nx * nx + ny * ny + nz * nz ) || 1 );
		faceNormals[ 3 * f + 0 ] = nx * invLength;
		faceNormals[ 3 * f + 1 ] = ny * invLength;
		faceNormals[ 3 * f + 2 ] = nz * invLength;

	}

	// assign an id to each vertex, sharing the id between vertices with the same
	// quantized position via an open-addressed hash table (slots hold id + 1, 0 means empty)
	const vertexIds = new Int32Array( vertexCount );
	const quantized = new Float64Array( vertexCount * 3 );

	let tableSize = 1;
	while ( tableSize < vertexCount * 2 ) tableSize <<= 1;
	const tableMask = tableSize - 1;
	const table = new Int32Array( tableSize );

	let uniqueCount = 0;
	for ( let i = 0; i < vertexCount; i ++ ) {

		const i3 = 3 * i;
		const qx = Math.trunc( positions[ i3 + 0 ] * hashMultiplier );
		const qy = Math.trunc( positions[ i3 + 1 ] * hashMultiplier );
		const qz = Math.trunc( positions[ i3 + 2 ] * hashMultiplier );

		let slot = ( Math.imul( qx, 73856093 ) ^ Math.imul( qy, 19349663 ) ^ Math.imul( qz, 83492791 ) ) & tableMask;

		while ( true ) {

			const id = table[ slot ];

			if ( id === 0 ) {

				const q3 = 3 * uniqueCount;
				quantized[ q3 + 0 ] = qx;
				quantized[ q3 + 1 ] = qy;
				quantized[ q3 + 2 ] = qz;

				table[ slot ] = uniqueCount + 1;
				vertexIds[ i ] = uniqueCount ++;
				break;

			}

			const q3 = 3 * ( id - 1 );

			if ( quantized[ q3 + 0 ] === qx && quantized[ q3 + 1 ] === qy && quantized[ q3 + 2 ] === qz ) {

				vertexIds[ i ] = id - 1;
				break;

			}

			slot = ( slot + 1 ) & tableMask;

		}

	}

	// bucket the faces surrounding each unique vertex position
	const bucketOffsets = new Int32Array( uniqueCount + 1 );
	for ( let i = 0; i < vertexCount; i ++ ) bucketOffsets[ vertexIds[ i ] + 1 ] ++;
	for ( let i = 0; i < uniqueCount; i ++ ) bucketOffsets[ i + 1 ] += bucketOffsets[ i ];

	const bucketFaces = new Int32Array( vertexCount );
	const bucketCursors = bucketOffsets.slice( 0, uniqueCount );
	for ( let f = 0; f < faceCount; f ++ ) {

		const f3 = 3 * f;
		bucketFaces[ bucketCursors[ vertexIds[ f3 + 0 ] ] ++ ] = f;
		bucketFaces[ bucketCursors[ vertexIds[ f3 + 1 ] ] ++ ] = f;
		bucketFaces[ bucketCursors[ vertexIds[ f3 + 2 ] ] ++ ] = f;

	}

	// average the normals of the faces surrounding each vertex if they are within the
	// provided crease threshold
	const normalArray = new Float32Array( vertexCount * 3 );
	for ( let f = 0; f < faceCount; f ++ ) {

		const f3 = 3 * f;
		const nx = faceNormals[ f3 + 0 ];
		const ny = faceNormals[ f3 + 1 ];
		const nz = faceNormals[ f3 + 2 ];

		for ( let n = 0; n < 3; n ++ ) {

			const i = f3 + n;
			const id = vertexIds[ i ];

			let sumX = 0, sumY = 0, sumZ = 0;

			for ( let k = bucketOffsets[ id ], end = bucketOffsets[ id + 1 ]; k < end; k ++ ) {

				const o3 = 3 * bucketFaces[ k ];
				const ox = faceNormals[ o3 + 0 ];
				const oy = faceNormals[ o3 + 1 ];
				const oz = faceNormals[ o3 + 2 ];

				if ( nx * ox + ny * oy + nz * oz > creaseDot ) {

					sumX += ox;
					sumY += oy;
					sumZ += oz;

				}

			}

			const invLength = 1 / ( Math.sqrt( sumX * sumX + sumY * sumY + sumZ * sumZ ) || 1 );
			normalArray[ 3 * i + 0 ] = sumX * invLength;
			normalArray[ 3 * i + 1 ] = sumY * invLength;
			normalArray[ 3 * i + 2 ] = sumZ * invLength;

		}

	}

	resultGeometry.setAttribute( 'normal', new BufferAttribute( normalArray, 3, false ) );
	return resultGeometry;

}

/**
 * Copies attribute entries in the order specified by the source vertex indices.
 * Preserves raw values, attribute type and metadata. Reuse the same buffer map
 * across calls to preserve shared interleaved buffers for the same mapping.
 *
 * @param {BufferAttribute|InterleavedBufferAttribute} attribute - The source attribute.
 * @param {Array<number>|TypedArray} sourceIndices - The source index for each output vertex.
 * @param {Map<InterleavedBuffer, InterleavedBuffer>} [buffers] - Shared interleaved buffer copies.
 * @return {BufferAttribute|InterleavedBufferAttribute} The remapped attribute.
 */
function remapAttribute( attribute, sourceIndices, buffers = new Map() ) {

	const interleaved = attribute.isInterleavedBufferAttribute;
	const source = interleaved ? attribute.data : attribute;
	const stride = interleaved ? source.stride : attribute.itemSize;
	let data = interleaved ? buffers.get( source ) : undefined;

	if ( data === undefined ) {

		const array = new source.array.constructor( sourceIndices.length * stride );
		for ( let i = 0; i < sourceIndices.length; i ++ ) {

			for ( let j = 0; j < stride; j ++ ) array[ i * stride + j ] = source.array[ sourceIndices[ i ] * stride + j ];

		}

		data = interleaved
			? new source.constructor( array, stride, source.meshPerAttribute )
			: new attribute.constructor( array, attribute.itemSize, attribute.normalized, attribute.meshPerAttribute );
		data.setUsage( source.usage );
		if ( interleaved ) buffers.set( source, data );

	}

	const result = interleaved ? new attribute.constructor( data, attribute.itemSize, attribute.offset, attribute.normalized ) : data;
	result.name = attribute.name;
	if ( ! interleaved ) result.gpuType = attribute.gpuType;
	return result;

}


return {mergeGeometries};
})();
const {RoundedBoxGeometry} = (() => {
const {
	BoxGeometry,
	Vector3
} = T;

const _tempNormal = new Vector3();

function getUv( faceDirVector, normal, uvAxis, projectionAxis, radius, sideLength ) {

	const totArcLength = 2 * Math.PI * radius / 4;

	// length of the planes between the arcs on each axis
	const centerLength = Math.max( sideLength - 2 * radius, 0 );
	const halfArc = Math.PI / 4;

	// Get the vector projected onto the Y plane
	_tempNormal.copy( normal );
	_tempNormal[ projectionAxis ] = 0;
	_tempNormal.normalize();

	// total amount of UV space alloted to a single arc
	const arcUvRatio = 0.5 * totArcLength / ( totArcLength + centerLength );

	// the distance along one arc the point is at
	const arcAngleRatio = 1.0 - ( _tempNormal.angleTo( faceDirVector ) / halfArc );

	if ( Math.sign( _tempNormal[ uvAxis ] ) === 1 ) {

		return arcAngleRatio * arcUvRatio;

	} else {

		// total amount of UV space alloted to the plane between the arcs
		const lenUv = centerLength / ( totArcLength + centerLength );
		return lenUv + arcUvRatio + arcUvRatio * ( 1.0 - arcAngleRatio );

	}

}

/**
 * A special type of box geometry with rounded corners and edges.
 *
 * ```js
 * const geometry = new U.RoundedBoxGeometry();
 * const material = new THREE.MeshStandardMaterial( { color: 0x00ff00 } );
 * const cube = new THREE.Mesh( geometry, material );
 * scene.add( cube );
 * ```
 *
 * @augments BoxGeometry
 * @three_import import { U.RoundedBoxGeometry } from 'three/addons/geometries/U.RoundedBoxGeometry.js';
 */
class RoundedBoxGeometry extends BoxGeometry {

	/**
	 * Constructs a new rounded box geometry.
	 *
	 * @param {number} [width=1] - The width. That is, the length of the edges parallel to the X axis.
	 * @param {number} [height=1] - The height. That is, the length of the edges parallel to the Y axis.
	 * @param {number} [depth=1] - The depth. That is, the length of the edges parallel to the Z axis.
	 * @param {number} [segments=2] - Number of segments that form the rounded corners.
	 * @param {number} [radius=0.1] - The radius of the rounded corners.
	 */
	constructor( width = 1, height = 1, depth = 1, segments = 2, radius = 0.1 ) {

		// calculate total segments needed &
		// ensure it's odd so that we have a plane connecting the rounded corners
		const totalSegments = segments * 2 + 1;

		// ensure radius isn't bigger than shortest side
		radius = Math.min( width / 2, height / 2, depth / 2, radius );

		// start with a unit box geometry, its vertices will be modified to form the rounded box
		super( 1, 1, 1, totalSegments, totalSegments, totalSegments );

		this.type = 'U.RoundedBoxGeometry';

		/**
		 * Holds the constructor parameters that have been
		 * used to generate the geometry. Any modification
		 * after instantiation does not change the geometry.
		 *
		 * @type {Object}
		 */
		this.parameters = {
			width: width,
			height: height,
			depth: depth,
			segments: segments,
			radius: radius,
		};

		// if totalSegments is 1, no rounding is needed - return regular box
		if ( totalSegments === 1 ) return;

		const geometry2 = this.toNonIndexed();

		this.index = null;
		this.attributes.position = geometry2.attributes.position;
		this.attributes.normal = geometry2.attributes.normal;
		this.attributes.uv = geometry2.attributes.uv;

		//

		const position = new Vector3();
		const normal = new Vector3();

		const box = new Vector3( width, height, depth ).divideScalar( 2 ).subScalar( radius );

		const positions = this.attributes.position.array;
		const normals = this.attributes.normal.array;
		const uvs = this.attributes.uv.array;

		const faceTris = positions.length / 6;
		const faceDirVector = new Vector3();
		const halfSegmentSize = 0.5 / totalSegments;

		for ( let i = 0, j = 0; i < positions.length; i += 3, j += 2 ) {

			position.fromArray( positions, i );
			normal.copy( position );
			normal.x -= Math.sign( normal.x ) * halfSegmentSize;
			normal.y -= Math.sign( normal.y ) * halfSegmentSize;
			normal.z -= Math.sign( normal.z ) * halfSegmentSize;
			normal.normalize();

			positions[ i + 0 ] = box.x * Math.sign( position.x ) + normal.x * radius;
			positions[ i + 1 ] = box.y * Math.sign( position.y ) + normal.y * radius;
			positions[ i + 2 ] = box.z * Math.sign( position.z ) + normal.z * radius;

			normals[ i + 0 ] = normal.x;
			normals[ i + 1 ] = normal.y;
			normals[ i + 2 ] = normal.z;

			const side = Math.floor( i / faceTris );

			switch ( side ) {

				case 0: // right

					// generate UVs along Z then Y
					faceDirVector.set( 1, 0, 0 );
					uvs[ j + 0 ] = getUv( faceDirVector, normal, 'z', 'y', radius, depth );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'z', radius, height );
					break;

				case 1: // left

					// generate UVs along Z then Y
					faceDirVector.set( - 1, 0, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'z', 'y', radius, depth );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'z', radius, height );
					break;

				case 2: // top

					// generate UVs along X then Z
					faceDirVector.set( 0, 1, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'z', radius, width );
					uvs[ j + 1 ] = getUv( faceDirVector, normal, 'z', 'x', radius, depth );
					break;

				case 3: // bottom

					// generate UVs along X then Z
					faceDirVector.set( 0, - 1, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'z', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'z', 'x', radius, depth );
					break;

				case 4: // front

					// generate UVs along X then Y
					faceDirVector.set( 0, 0, 1 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'y', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'x', radius, height );
					break;

				case 5: // back

					// generate UVs along X then Y
					faceDirVector.set( 0, 0, - 1 );
					uvs[ j + 0 ] = getUv( faceDirVector, normal, 'x', 'y', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'x', radius, height );
					break;

			}

		}

	}

	/**
	 * Factory method for creating an instance of this class from the given
	 * JSON object.
	 *
	 * @param {Object} data - A JSON object representing the serialized geometry.
	 * @returns {U.RoundedBoxGeometry} A new instance.
	 */
	static fromJSON( data ) {

		return new U.RoundedBoxGeometry(
			data.width,
			data.height,
			data.depth,
			data.segments,
			data.radius
		);

	}


}


return {RoundedBoxGeometry};
})();
  return { mergeGeometries, RoundedBoxGeometry };
}
export async function createWilds(T, opts = {}) {
  const U = makeUtilsCache(T);
  const GLTFLoaderClass = opts.GLTFLoader;
  const base = opts.base || 'assets/canglan/';

const A = { tex: {}, glb: {}, aniso: 8 };
const REM = 'assets/canglan/';
const texCache = new Map();
function tex(name) {
  if (texCache.has(name)) return texCache.get(name);
  if (!A.tex[name]) return null;
  const t = new T.Texture(A.tex[name]); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = A.aniso;
  t.colorSpace = name.endsWith('_c') ? T.SRGBColorSpace : T.NoColorSpace; t.needsUpdate = true;
  texCache.set(name, t); return t;
}
function packNR(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { prev && prev.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * texture2D(normalMap, vNormalMapUv).b * 1.6, .04, 1.);')
      .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy)));')); };
  return mat;
}
function pbr(set, o = {}) { const { ns = 1, ...rest } = o; const c = tex(set + '_c'), n = tex(set + '_n');
  if (!c) return new T.MeshStandardMaterial({ color: 0x8f9c8c, roughness: .82, metalness: 0, ...rest });
  const m = new T.MeshStandardMaterial({ map: c, ...(n ? { normalMap: n, normalScale: new T.Vector2(ns, ns) } : {}), roughness: 1, metalness: 0, ...rest });
  return n ? packNR(m) : m;
}
function texArray() { return null; }
const AS = { A, tex, pbr, texArray };
const shared = { irradiance: { value: null }, lampPower: { value: .7 }, time: { value: 0 }, wind: { value: .8 }, sunDir: { value: new T.Vector3(-.55, .95, .42).normalize() }, sunCol: { value: new T.Color(0xffedd2) }, hero: { value: new T.Vector3(0, -100, 0) }, occ: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, -100, 0, 0)) }, msaa: { value: 0 } };

const {noise,fbm,smooth,lerp,Rand} = (() => {
/** Value noise + fbm used for terrain, scattering and procedural textures. */
const P = new Float32Array(65536); { let s = 12345; for (let i = 0; i < 65536; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; P[i] = (s >>> 8) / 0x7fffff; } }
const h = (i, j) => P[((i * 374761 + j * 668265) ^ (j * 1274)) & 65535];
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }
function fbm(x, y, o = 4) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += noise(x, y) * a; n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; }
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
class Rand { constructor(s = 1) { this.s = s >>> 0; } n() { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } r(a, b) { return a + (b - a) * this.n(); } pick(a) { return a[(this.n() * a.length) | 0]; } }

return {noise,fbm,smooth,lerp,Rand};
})();
var __wildOcclude;
const {finish,lanternLight,shade} = (() => {
/** Surface relief for architecture. These run inside the existing packed
 * normal/roughness PBR pass, so shadowing and occlusion still apply.
 * Author-space UV tags distinguish roof sheets from trim and silk lamps
 * from solid glints within the same draw call. All source maps repeat. */


const relief = {
  // Glazed half-round tiles. The vertical lip catches light on one side
  // and casts a narrow contact shadow on the next course.
  roof: /* glsl */`
    vec2 pitch = vec2((vMapUv.x-128.)*5.35,vMapUv.y*4.15);
    vec2 du = fwidth(pitch);
    float tile = step(100.,vMapUv.x)*(1.-smoothstep(.21,.62,max(du.x,du.y)));
    vec2 p = fract(pitch);
    float rib = cos(6.283185*p.x);
    float roll = .5+.5*rib;
    float lip = 1.-smoothstep(.025,.1,abs(p.y-.905));
    float seam = 1.-smoothstep(.015,.18,p.y);
    float trough = 1.-smoothstep(.02,.13,abs(p.x-.5));
    float mottling = fract(dot(floor(pitch),vec2(.618,.414)));
    diffuseColor.rgb *= mix(vec3(1.), vec3(.93,1.05,1.12)*
      (.73+.47*roll+.22*mottling+.42*lip-.43*seam-.30*trough),tile);
    bevel = tile * vec2(.46*sin(6.283185*p.x), .36*lip-.27*seam);
    polish = tile * (.12+.11*roll-.14*seam);`,
  // Staggered ashlar, recessed mortar and cool stains below the joint.
  stone: /* glsl */`
    vec2 courses = vMapUv*vec2(3.,6.);
    vec2 fw = fwidth(courses);
    float lod = 1.-smoothstep(.17,.51,max(fw.x,fw.y));
    courses.x += .5*mod(floor(courses.y),2.);
    vec2 center = fract(courses)-.5;
    vec2 d = (.5-abs(center))*vec2(1.,.5);
    float edge = min(d.x,d.y)+.008*(grain-1.);
    float grout = (1.-smoothstep(.004,.021,edge))*lod;
    float block = fract(dot(floor(courses),vec2(.731,.389)));
    diffuseColor.rgb *= (1.+.19*lod*(block-.5)-.63*grout);
    diffuseColor.rgb *= mix(vec3(1.),vec3(.54,.74,.62),
      .78*smoothstep(.99,1.55,stain+.16*grain)*lod*(1.-smoothstep(.02,.21,edge)));
    bevel = .53*lod*sign(center)*(1.-smoothstep(vec2(.005),vec2(.031),d));`,
  // Overlapping arcs in the enamel, with a double gold wire inlay.
  glaze: /* glsl */`
    vec2 p = vMapUv*vec2(6.1,9.4);
    float lod = 1.-smoothstep(.08,.32,max(fwidth(p.x),fwidth(p.y)));
    p.x += .5*mod(floor(p.y),2.);
    vec2 q = fract(p)-vec2(.5,0.);
    q.y *= .71;
    float curve = length(q)-.50;
    float wire = smoothstep(.0,.078,q.y)*(1.-smoothstep(.016,.049,min(abs(curve),abs(curve+.108))));
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.89,.52,.155),.72*wire*lod);
    bevel = lod*.24*wire*q;
    polish = .078;`,
  metal: /* glsl */`
    float oxide = smoothstep(1.12,1.89,stain*.81+grain*.32);
    diffuseColor.rgb *= mix(vec3(1.13,1.053,.97),vec3(.45,.74,.79),oxide);
    polish = .079-.19*oxide;`,
  wood: /* glsl */`
    float veins = vMapUv.x*78.+1.36*grain+.94*stain;
    float detail = 1.-smoothstep(.15,.48,fwidth(vMapUv.x)*78.);
    float fibre = sin(6.283185*veins);
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.13,1.032,.88)*(.96+.166*fibre),detail);
    bevel.x = .06*detail*fibre;
    polish = .072-.036*fibre*detail;`,
};

function finish(set, color, options = {}) {
  const ref = { marble:.34, metal:.032, roof:.123, wood:.031 }[set];
  const art = set === 'marble' ? (options.metalness ? 'glaze' : 'stone') : set;
  const material = AS.pbr(set, {vertexColors:true,color,...options});
  const pack = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'arch-relief-' + art;
  material.onBeforeCompile = (shader,renderer) => {
    pack.call(material,shader,renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`
        float stain = dot(texture2D(map,vMapUv).rgb,vec3(.33,.5,.17))/${ref};
        float grain = dot(texture2D(map,vMapUv*3.17).rgb,vec3(.32,.52,.16))/${ref};
        diffuseColor.rgb *= clamp(.44+.415*stain+.145*grain,.51,1.48);
        vec2 bevel = vec2(0.);
        float polish = 0.;
        ${relief[art]}`)
      .replace('mapN.xy *= normalScale;', 'mapN.xy = mapN.xy * normalScale + bevel;')
      .replace('#include <metalnessmap_fragment>', `
        roughnessFactor = clamp(roughnessFactor-polish,.15,1.);
        #include <metalnessmap_fragment>`);
  };
  return material;
}

// Lamp and casement masks share the emissive geometry batch. Store the
// number of lacquer ribs in the U span. A high offset flags a flat sash.
function shade(B,key,geo,matrix,panels=6,window=false) {
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setX(i,(window?192:128)+panels*uv.getX(i));
  B.add(key,geo,matrix,0xffffff,true);
}

function lanternLight(options) {
  const mat=new T.MeshStandardMaterial({ vertexColors:true,...options });
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLantern;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLantern=uv;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLantern;')
      .replace('#include <emissivemap_fragment>', /* glsl */`
        vec2 fw = fwidth(vLantern);
        if(vLantern.x > 100.) {
          bool sash = vLantern.x>180.;
          vec2 q = vec2(fract(vLantern.x)-.5,vLantern.y-.5);
          float lod = 1.-smoothstep(.13,.48,max(fw.x,fw.y*4.));
          float bars = smoothstep(.422,.475,abs(q.x));
          float bands = abs(q.y)-.357;
          float gold = 1.-smoothstep(.017,.034,abs(bands));
          float crest = abs(q.x*.35)+abs(q.y);
          float piping = 1.-smoothstep(.016,.034,abs(crest-.104));
          if(sash) {
            float diamonds = abs(q.x)+abs(fract(q.y*3.+.5)-.5);
            piping = 1.-smoothstep(.035,.09,abs(diamonds-.5));
          }
          float shade = max(max(bars,piping),gold);
          float light = 1.-smoothstep(.06,.52,abs(q.y));
          vec3 silk = mix(vec3(.46,.21,.12),vec3(1.83,1.53,1.2),light);
          totalEmissiveRadiance *= mix(silk,vec3(.047,.023,.014),shade*lod);
          diffuseColor.rgb += vec3(.6,.31,.09)*max(gold,piping)*lod;
        }
      `);
  };
  return mat;
}

return {finish,lanternLight,shade};
})();
const {crystalMat,aureole,mats,fadeMats,Batch,place,mul,box,lathe,cyl,prism,tube,crystalGeo,roof,bracket,octRoof,column,dragonColumn,lantern,steps,railing,hall,pagoda,arch,bridge,towerGeometry,rubbleGeometry,crystalBase} = (() => {
/** Procedural Eastern-fantasy architecture. Parts are collected per material, then merged into few draw calls. */







/** A polished double-point cut with thin rim highlights and a refracted,
 * moving centre. UVs follow the facets even in merged world-space batches. */
function crystalMat(color, emissive = 1.2) {
  const m = new T.MeshPhysicalMaterial({
    color, roughness: .145, metalness: .07, emissive: color, emissiveIntensity: emissive,
    clearcoat: .89, clearcoatRoughness: .092, flatShading: true, envMapIntensity: 1.24
  });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vJewel;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJewel=uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vJewel; uniform float uTime;')
      .replace('#include <emissivemap_fragment>', `
        vec3 V = normalize(vViewPosition);
        float grazing = 1.-abs(dot(V,normal));
        vec3 internal = refract(-V,normal,.66);
        float x = vJewel.x, y = vJewel.y;
        float edge = min(fract(x),1.-fract(x));
        float width = clamp(fwidth(x),.007,.15);
        float rim = (1.-smoothstep(.0,.013+width,edge))*min(1.,.036/width);
        float path = x + internal.x*1.6 + internal.y*y + y*.98;
        float shard = abs(2.*fract(path*.93+y*.55)-1.);
        float wave = sin(path*4.75-y*8.2+.9*sin(y*10.+uTime*.65));
        float heart = max(0.,1.-abs(y-.48)*2.32);
        float ray = pow(max(0.,1.-shard),6.)*heart;
        float glint = smoothstep(.88,1.,sin(9.*y-uTime*1.47+internal.x*4.));
        vec3 light = mix(emissive,vec3(.97,.99,1.),.43);
        float flare = pow(grazing,2.4)+rim*.61;
        diffuseColor.rgb *= .075+.20*shard;
        totalEmissiveRadiance =
           emissive*(.078+.20*wave*wave+heart*(.29+.85*shard)+y*y*.49)
         + light*(flare*.70+ray*.89+pow(heart,6.)*.18+.26*glint*shard)
         + vec3(.97,.89,.76)*rim*glint*1.42;
      `);
  };
  return m;
}

function glowTexture() {
  const n=64, pixels=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const r=Math.hypot((i+.5)/n-.5,(j+.5)/n-.5)*2;
    const w=Math.pow(Math.max(0,1-r),2)*(.35+.64*Math.exp(-12*r*r));
    const k=(j*n+i)*4;
    pixels[k]=pixels[k+1]=pixels[k+2]=w*255; pixels[k+3]=255;
  }
  const tex=new T.DataTexture(pixels,n,n);
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
const lightPlane = new T.PlaneGeometry(1,1).rotateX(-.87);
function aureole(B,m,tone,size) {
  const tint = tone==='glowB' ? 0x38d9ff : tone==='glowR' ? 0xff622e : 0xffb756;
  B.add('glowAura',lightPlane,mul(m,place(0,.04,.045,0,size)),tint,true);
}
let M = null, MO = null;
const rgb = (r, g, b) => new T.Color().setRGB(r, g, b);
/** one restrained palette for every structure: cool grey stone, aged brass, deep team lacquer, crystal */
function make() { return {
    glowAura: new T.MeshBasicMaterial({ map: glowTexture(), vertexColors:true, transparent:true, depthWrite:false, depthTest:true, blending:T.AdditiveBlending, side:T.DoubleSide, opacity:.79 }),
    blueGlaze: finish('marble',0x14677a,{roughness:.24,metalness:.26,ns:.75}),
    redGlaze: finish('marble',0x983626,{roughness:.28,metalness:.21,ns:.75}),
    jade: finish('marble',0x71b8b3,{roughness:.32,metalness:.17,ns:.42}),
    marble: AS.pbr('marble', { vertexColors: true, color: rgb(0.66, 0.87, 1.5) }), stone: finish('marble', 0x919ea9, {roughness:.79}), block: AS.pbr('block', { vertexColors: true, color: rgb(1.15, 1.55, 2.4) }), sand: AS.pbr('sand', { vertexColors: true, color: rgb(1.3, 1.62, 2.6) }), brick: AS.pbr('brick', { vertexColors: true }),
    gold: finish('metal', 0xeeb967, { metalness: .78, roughness: .34, ns: .26 }), bronze: finish('metal', 0x8f7350, { metalness: 0.65, roughness: 0.75, ns: 0.5 }),
    lacquer: finish('wood', 0x7e3228, { roughness: 0.6, ns: 0.5 }), wood: finish('wood',0x9a6243,{roughness:.74,ns:.82}), bark: AS.pbr('bark', { vertexColors: true }),
    roofB: finish('roof', 0x14516a, { roughness: .48, metalness: 0.08 }), roofR: finish('roof', 0x832b26, { roughness: .50, metalness: 0.08 }), roofG: finish('roof', 0x417570, { roughness: .47, metalness: 0.08 }),
    crysB: crystalMat(0x007fce, 1.31), crysR: crystalMat(0xe52b16, 1.42), crysV: crystalMat(0x7a4ce0, 0.9), crysG: crystalMat(0x34c090, 0.7),
    glowB: lanternLight({ color: 0x0a2a33, emissive: 0x4fd0ee, emissiveIntensity: 1.5 }), glowR: lanternLight({ color: 0x330a06, emissive: 0xff6a3c, emissiveIntensity: 1.5 }), glowG: lanternLight({ color: 0x332408, emissive: 0xffc27a, emissiveIntensity: 1.15 }),
  }; }
const mats = () => (M ??= make());
/** the same palette with the see-through treatment, for lane towers and base crystals */
const fadeMats = () => { if (!MO) { MO = make(); for (const k in MO) __wildOcclude(MO[k], k, 0.3); } return MO; };
const _c = new T.Color();
const UVS = { marble: 0.28, block: 0.3, sand: 0.28, brick: 0.3, gold: 0.5, bronze: 0.5, lacquer: 0.5, wood: 0.5, bark: 0.4 };

class Batch {
  constructor(chunk = 0) { this.parts = new Map(); this.chunk = chunk; }
  /** matKey, geometry, matrix|[x,y,z,ry,s], tint */
  add(key, geo, mtx = null, tint = 0xffffff, keepUv = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); const m = mtx instanceof T.Matrix4 ? mtx : mtx ? place(...mtx) : null; if (m) { g.applyMatrix4(m); if (m.determinant() < 0) flip(g); }
    const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3); _c.set(tint); for (let i = 0; i < p.count; i++) { c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b; } g.setAttribute('color', new T.BufferAttribute(c, 3));
    if ((!keepUv && !key.startsWith("crys")) || !g.attributes.uv) { const uv = new Float32Array(p.count * 2), s = UVS[key] || 0.3; for (let i = 0; i < p.count; i += 3) { const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)); for (let k = i; k < i + 3; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); uv[k * 2] = (ay > ax && ay > az ? x : ax > az ? z : x) * s; uv[k * 2 + 1] = (ay > ax && ay > az ? z : y) * s; } } g.setAttribute('uv', new T.BufferAttribute(uv, 2)); }
    let ck = ''; if (this.chunk) { g.computeBoundingBox(); const b = g.boundingBox; ck = '|' + Math.floor((b.min.x + b.max.x) / 2 / this.chunk) + ',' + Math.floor((b.min.z + b.max.z) / 2 / this.chunk); }
    const k = key + ck; if (!this.parts.has(k)) this.parts.set(k, []); this.parts.get(k).push(g); return this;
  }
  build({ cast = true, recv = true, fade = false } = {}) { const G = new T.Group(), mt = fade ? fadeMats() : mats(); for (const [k, L] of this.parts) { const g = U.mergeGeometries(L, false); g.computeBoundingSphere(); const m = new T.Mesh(g, mt[k.split('|')[0]]); m.castShadow = cast && !k.startsWith('glow'); m.receiveShadow = recv; m.matrixAutoUpdate = false; G.add(m); } this.parts.clear(); return G; }
}
function flip(g) { for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], s = a.itemSize, d = a.array; for (let i = 0; i < a.count; i += 3) for (let q = 0; q < s; q++) { const t = d[i * s + q]; d[i * s + q] = d[(i + 2) * s + q]; d[(i + 2) * s + q] = t; } } }
const _q = new T.Quaternion(), _e = new T.Euler();
function place(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) { const v = Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s); return new T.Matrix4().compose(new T.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), v); }
const mul = (a, ...b) => b.reduce((m, q) => m.clone().multiply(q), a);

// Skip the nine-fold geometry cost for subpixel bevels on thin filigree.
const box = (w, h, d, r = 0.04) => r < .024 ? new T.BoxGeometry(w,h,d) : new U.RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
const lathe = (pts, n = 20) => new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), n);
const cyl = (a, b, h, n = 14) => new T.CylinderGeometry(a, b, h, n);
function prism(n, r0, r1, h, rot = 0) { const g = new T.CylinderGeometry(r1, r0, h, n, 1); g.rotateY(rot); const q = g.toNonIndexed(); q.computeVertexNormals(); return q; }
function tube(pts, r, seg = 24, rad = 6, taper = null) { const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))); const g = new T.TubeGeometry(c, seg, r, rad); if (taper) { const p = g.attributes.position; for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), k = taper(i / seg); for (let j = 0; j <= rad; j++) { const q = i * (rad + 1) + j; p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k); } } g.computeVertexNormals(); } return g; }
function crystalGeo(r,h,n=6,tip=.32) {
  const p=1-tip;
  const rings=[[0,0],[.43,.10],[.94,.32],[1,.365],[.92,p],[.84,p+.042],[.16,.955],[0,1]];
  const g=lathe(rings.map(([x,y])=>[x*r,y*h]),n);
  const uv=g.attributes.uv, pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const j=i%rings.length, ang=(j===1 ? .3 : j===3 ? -.125 : j===4 ? .245 : j===6 ? -.23 : 0)*6/n;
    const x=pos.getX(i), z=pos.getZ(i);
    pos.setXYZ(i,x*Math.cos(ang)+z*Math.sin(ang),pos.getY(i),z*Math.cos(ang)-x*Math.sin(ang));
    uv.setXY(i,uv.getX(i)*n,rings[j][1]);
  }
  const jewel=g.toNonIndexed();
  jewel.computeVertexNormals();
  return jewel;
}

/** Curved hipped roof with corrugated tiles, upturned corners and gold ridges. Origin at eave height. */
function roof(B, m, w, d, h, { key = 'roofB', over = 0, ridge = 0.35, up = 0.55, gold = 'gold', tint = 0xffffff } = {}) {
  w += over; d += over; const rw = Math.max(0.05, w * ridge), prof = (v) => 1 - Math.pow(v, 0.62); // concave sweep
  const surf = (uLen0, uLen1, depth0, depth1, rot, half) => { const nu = Math.max(10, Math.round(uLen1 / 0.17)), nv = 7, pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = (i / nu) * 2 - 1, L = (uLen0 + (uLen1 - uLen0) * v) / 2, cu = Math.pow(Math.abs(u), 5) * v * v * up, tile = Math.abs(Math.sin((i / nu) * Math.PI * nu * 0.5)) * 0.055; pos.push(u * L * (1 + cu * 0.05), h * prof(v) + cu + tile, depth0 + (depth1 - depth0) * v + cu * 0.2); uv.push(128 + u * L * 0.55, v * Math.hypot(h, depth1 - depth0) * 0.55); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); B.add(key, g, mul(m, place(0, 0, 0, rot)), tint, true); };
  surf(rw, w, 0, d / 2, 0); surf(rw, w, 0, d / 2, Math.PI); surf(0.02, d, rw / 2, w / 2, Math.PI / 2); surf(0.02, d, rw / 2, w / 2, -Math.PI / 2);
  for(const yaw of [0,Math.PI,Math.PI*.5,-Math.PI*.5]){
    const xLen=yaw===0||yaw===Math.PI?w:d, zLen=xLen===w?d:w;
    const rim=[];
    for(let j=0;j<=12;j++){
      const u=1-j/6,y=Math.pow(Math.abs(u),5)*up;
      rim.push([u*xLen*.5*(1+.05*y),y,zLen*.5+y*.2]);
    }
    roofSoffit(B,'wood',rim,mul(m,place(0,0,0,yaw)));
  }
  B.add('wood', box(w * 0.94, 0.1, d * 0.94,.017), mul(m, place(0, -0.05, 0)), 0xb26852);
  B.add(gold, tube([[-rw / 2 - 0.25, h + 0.3, 0], [-rw / 2, h + 0.08, 0], [0, h + 0.03, 0], [rw / 2, h + 0.08, 0], [rw / 2 + 0.25, h + 0.3, 0]], 0.085, 14, 6), m);
  for (const sx of [1, -1]) for (const sz of [1, -1]) { const P = []; for (let i = 0; i <= 6; i++) { const v = i / 6; P.push([sx * (rw / 2 + (w / 2 - rw / 2) * v), h * prof(v) + 0.07 + v * v * up, sz * (d / 2) * v]); } P.push([sx * (w / 2 + 0.22), up + 0.36, sz * (d / 2 + 0.22)]); B.add(gold, tube(P, 0.075, 14, 5, (t) => 1.15 - t * 0.5), m); }
}
/** Interlocking dougong brackets, a finial and hanging lamp. Local +Z
 * points out, origin at the base of the eave on the supporting column. */
function bracket(B,m,key='roofG',glow='glowG',lamp=true) {
  const at=(...v)=>mul(m,place(...v));
  B.add(key,box(.33,.18,.33,.01),at(0,-.59,.02),0x9d9191);
  B.add('gold',box(.48,.067,.43,.01),at(0,-.471,.073));
  B.add(key,box(.68,.14,.276,.01),at(0,-.379,.084));
  B.add(key,box(.22,.19,.82,.01),at(0,-.216,.20,0,1,-.16));
  B.add('gold',box(.23,.049,.77,.01),at(0,-.309,.21,0,1,-.16));
  for(const d of [1,-1]){
    B.add(key,box(.21,.285,.286,0),at(d*.27,-.296,.114,0,1,0,-d*.37));
    B.add('gold',box(.28,.042,.31,0),at(d*.32,-.166,.114));
  }
  if(!lamp) return;
  B.add('gold',prism(5,.019,.018,.62),at(0,-.34,.568));
  B.add('gold',prism(6,.162,.05,.12),at(0,-.641,.568));
  shade(B,glow,lathe([[.087,-1.04],[.14,-.99],[.158,-.8],[.12,-.7]],8),at(0,0,.568),8);
  B.add('gold',prism(6,.04,.14,.113),at(0,-1.066,.568));
  B.add(key,prism(5,.025,.061,.23),at(0,-1.201,.568));
}
// Fold the exposed edge back to the ceiling board. Looking up through an
// upturned roof should reveal a carved soffit instead of the sky.
function roofSoffit(B,key,rim,m) {
  const pos=[],idx=[];
  for(let i=0;i<rim.length;i++){
    const [x,y,z]=rim[i];
    const p=.90/(1+.12*y);
    pos.push(x,y,z,x*.992,y-.133,z*.992,x*p,-.077,z*p);
    if(i) for(let j=i*3;j<i*3+2;j++) idx.push(j-3,j,j+1,j-3,j+1,j-2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(idx); g.computeVertexNormals();
  B.add(key,g,m,key==='wood'?0x9c705d:0xd7dcf1);
}
function octRoof(B, m, r, h, { key = 'roofB', n = 8, up = 0.4, top = 0.12, carved = false } = {}) {
  const prof = (v) => 1 - Math.pow(v, 0.6); for (let k = 0; k < n; k++) { const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, nu = 10, nv = 6, pos = [], uv = [], idx = []; const A = [Math.cos(a0), Math.sin(a0)], C = [Math.cos(a1), Math.sin(a1)], side = r * 2 * Math.sin(Math.PI / n); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = i / nu, R = top + (r - top) * v, e = Math.pow(Math.abs(u * 2 - 1), 4) * v * v * up, R2 = R * (1 + e * 0.12); pos.push((A[0] + (C[0] - A[0]) * u) * R2, h * prof(v) + e + Math.abs(Math.sin(u * Math.PI * 5)) * 0.04 * v, (A[1] + (C[1] - A[1]) * u) * R2); uv.push(128 + u * side * 0.6, v * r * 0.6); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); B.add(key, g, m, 0xffffff, true);
    if(carved){
      const rim=[];
      for(let i=0;i<=10;i++){
        const t=i/10, y=up*Math.pow(Math.abs(t*2-1),4);
        const R=r*(1+.12*y);
        rim.push([R*(A[0]+(C[0]-A[0])*t), y+.006, R*(A[1]+(C[1]-A[1])*t)]);
      }
      roofSoffit(B,key,rim,m);
      B.add('gold',tube(rim,.036,10,4),m);
      B.add(key,tube(rim.map(([x,y,z])=>[x*.98,y-.071,z*.98]),.082,10,5),m,0x89898e);
      const stem=mul(m,place(0,0,0,Math.PI/2-a0));
      B.add('gold',tube([[0,up*.26,r*.8],[0,up*.63,r*.99],[0,up+.08,r+.24],[0,up+.29,r+.23]],.067,7,5,t=>1.25-.9*t),stem);
      B.add('gold',prism(5,.049,.041,.34),mul(stem,place(0,up-.12,r+.16)));
      B.add('gold',prism(6,.141,.061,.18),mul(stem,place(0,up-.296,r+.16)));
      B.add('glowG',prism(5,.04,.054,.117),mul(stem,place(0,up-.411,r+.16)));
      bracket(B,mul(stem,place(0,0,r-.71,0,.89)),key,'glowG',k%2===0);
    }
    const P = []; for (let i = 0; i <= 5; i++) { const v = i / 5, R = top + (r - top) * v; P.push([A[0] * R * (1 + v * v * up * 0.12), h * prof(v) + v * v * up + 0.05, A[1] * R * (1 + v * v * up * 0.12)]); } P.push([A[0] * (r + 0.28), up + 0.34, A[1] * (r + 0.28)]); B.add('gold', tube(P, 0.06, 10, 5, (t) => 1.1 - t * 0.5), m); }
  B.add('wood', prism(n, r * 0.94, r * 0.94, 0.08, Math.PI / 2 + (n % 2 ? 0 : 0)), mul(m, place(0, -0.03, 0)), 0xa03828);
}
function column(B, m, h, r, { key = 'lacquer', bands = true, tint = 0xffffff } = {}) { B.add(key, cyl(r * 0.92, r, h, 14), mul(m, place(0, h / 2, 0)), tint); B.add('marble', lathe([[0, 0], [r * 1.7, 0], [r * 1.7, 0.1], [r * 1.35, 0.2], [r * 1.5, 0.28], [r * 1.05, 0.36], [0, 0.36]], 14), m); if (bands) { B.add('gold', cyl(r * 1.08, r * 1.08, 0.12, 14), mul(m, place(0, 0.5, 0))); B.add('gold', lathe([[r, 0], [r * 1.2, 0.08], [r * 1.05, 0.16], [r * 1.5, 0.34], [0, 0.34]], 14), mul(m, place(0, h - 0.34, 0))); } }
function dragonColumn(B, m, h, r, glow = 'glowB', tint = 0xffffff) {
  const key=glow==='glowR'?'redGlaze':'blueGlaze';
  const at=(...v)=>mul(m,place(...v));
  B.add('gold',prism(12,r*2.08,r*2.11,.085),at(0,.405,0));
  B.add(key,prism(12,r*1.88,r*1.52,.22),at(0,.63,0));
  B.add('gold',prism(12,r*1.62,r*1.64,.064),at(0,.72,0));
  B.add('gold',prism(12,r*1.27,r*1.56,.12),at(0,h-.343,0));
  B.add(key,prism(12,r*1.61,r*1.76,.24),at(0,h-.166,0));
  B.add('gold',prism(12,r*1.81,r*1.89,.074),at(0,h-.022,0));
  B.add('jade',lathe([[r*1.92,0],[r*1.95,.075],[r*1.45,.18],[r,.27],[0,.27]],12),at(0,h,0),tint);
  B.add('gold',prism(8,r*1.19,r*1.26,.075),at(0,h+.256,0));
  B.add(glow,lathe([[r*.8,0],[r*.89,.155],[r*.72,.31],[0,.345]],8),at(0,h+.29,0));
  B.add(key,lathe([[r*1.52,0],[r*1.48,.111],[r*.6,.224],[0,.478]],8),at(0,h+.584,0));
  B.add('gold',prism(8,r*1.58,r*1.56,.055),at(0,h+.615,0));
  B.add('gold',prism(6,r*.4,0,.4),at(0,h+.986,0));
  aureole(B,at(0,h+.46,.215),glow,3);
  for(let k=0;k<6;k++){
    const q=at(0,h,0,k*Math.PI/3);
    B.add('gold',prism(5,.038,.047,.42),mul(q,place(0,.416,r*.835)));
    B.add('gold',box(.15,.15,.04,.01),mul(q,place(0,-.165,r*1.69,0,1,0,.785)));
  }
  B.add('marble', lathe([[0, 0], [r * 2.3, 0], [r * 2.3, 0.18], [r * 1.9, 0.3], [r * 2, 0.5], [r * 1.35, 0.72], [r, 0.8], [r * 0.94, h - 0.5], [r * 1.5, h - 0.2], [r * 1.5, h], [0, h]], 18), m, tint); const P = [], N = 34; for (let i = 0; i <= N; i++) { const t = i / N, a = t * Math.PI * 5, R = r * 1.22 + Math.sin(t * Math.PI) * r * 0.12; P.push([Math.cos(a) * R, 0.9 + t * (h - 1.7), Math.sin(a) * R]); } const L = P[N]; P.push([L[0] * 1.5, L[1] + 0.18, L[2] * 1.5 + 0.1]); B.add('gold', tube(P, r * 0.3, 90, 7, (t) => 0.25 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) * 0.95), m);
  const hd = mul(m, place(L[0] * 1.6, L[1] + 0.2, L[2] * 1.6, Math.atan2(L[0], L[2]), r * 1.5)); B.add('gold', box(0.5, 0.36, 0.8, 0.12), hd); B.add('gold', box(0.36, 0.16, 0.5, 0.06), mul(hd, place(0, -0.16, 0.36))); for (const s of [1, -1]) { B.add('gold', tube([[s * 0.16, 0.12, -0.2], [s * 0.32, 0.42, -0.45], [s * 0.3, 0.62, -0.8]], 0.06, 8, 5, (t) => 1.1 - t), hd); B.add(glow, new T.SphereGeometry(0.07, 8, 6), mul(hd, place(s * 0.2, 0.1, 0.22))); }
}
/** A small hexagonal shrine, repeated down the lane. Its lamp and radial
 * ornaments share the existing stone, brass and lit-material batches. */
function lantern(B, m, glow = 'glowG') {
  const at=(...p)=>mul(m,place(...p));
  B.add('stone',lathe([[0,-.27],[.46,-.27],[.46,.06],[.39,.17],[.26,.22],[.17,.4],[.14,.86],[.26,.98],[.36,1.05],[.33,1.18],[0,1.18]],8),m,0xb0bcc6);
  B.add('gold',prism(8,.41,.40,.049),at(0,.111,0));
  B.add('gold',prism(6,.36,.37,.061),at(0,1.16,0));
  shade(B,glow,lathe([[.20,-.235],[.248,-.184],[.249,.171],[.195,.235]],6),at(0,1.415,0));
  B.add('gold',prism(6,.33,.36,.055),at(0,1.643,0));
  B.add('gold',lathe([[.23,.32],[.184,.415],[.17,.462]],8),m);
  B.add('gold',prism(8,.22,.255,.041),at(0,.921,0));
  const strip = box(.04,.48,.04,.01);
  const ridge = prism(4,.037,.026,.48);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    B.add('stone',strip,mul(at(0,0,0,a),place(0,1.414,.25)),0x474f57);
    B.add('gold',ridge,mul(at(0,0,0,a),place(0,1.824,.384,0,1,2.01)));
    B.add('gold',new T.OctahedronGeometry(.081),mul(at(0,0,0,a),place(0,.688,.158,0,[.52,2.55,.45])));
  }
  const cap=lathe([[0,1.61],[.57,1.68],[.58,1.736],[.34,1.774],[.12,1.94],[0,1.95]],6).toNonIndexed();
  cap.computeVertexNormals();
  B.add('stone',cap,m,0x4c6b75);
  B.add('gold',lathe([[.13,1.89],[.105,1.98],[.044,2.04],[0,2.07]],6),m);
  B.add(glow,crystalGeo(.062,.16,5),at(0,2.01,0));
  aureole(B,at(0,1.58,.17),glow,2.57);
}
function steps(B, m, w, n, rise, run, key = 'marble') { for (let i = 0; i < n; i++) B.add(key, box(w, rise, run * (n - i), 0.03), mul(m, place(0, rise * (i + 0.5), (run * (n - i)) / 2))); }
function railing(B,m,len,h=.8){
  const n=Math.max(1,Math.round(len/1.6)), step=len/n;
  const at=(...a)=>mul(m,place(...a));
  const post=prism(8,.133,.114,h+.1,Math.PI/8);
  const cap=lathe([[.129,0],[.156,.053],[.101,.11],[.127,.166],[.061,.25],[0,.277]],6);
  const band=box(.249,.056,.249,.016);
  const radius=Math.min(step*.23,.31*h);
  const strut=box(radius*Math.SQRT2+.015,.066,.077,0);
  for(let i=0;i<=n;i++){
    const x=i*step-len/2;
    B.add('marble',post,at(x,(h+.1)*.5,0));
    B.add('marble',cap,at(x,h+.115,0));
    B.add('gold',band,at(x,h+.101,0));
    B.add('marble',box(.284,.154,.284,.02),at(x,.069,0));
    if(i===n)break;
    const c=x+step*.5;
    for(const sign of [-1,1]){
      B.add('marble',box(step-.196,.115,.137,.02),at(c,.48*h+sign*radius,0));
      for(const d of [-1,1]){
        B.add('gold',strut,at(c+sign*radius*.5,.48*h+d*radius*.5,0,0,1,0,-sign*d*Math.PI/4));
      }
      B.add('marble',box(.088,radius*2,.081,.01),at(c+sign*.266*step,.48*h,0));
    }
    B.add('gold',box(.045,radius*2,.05,0),at(c,.48*h,0));
    B.add('gold',box(radius*.514,radius*.514,.104,0),at(c,.48*h,0,0,1,0,Math.PI/4));
  }
}

/** A palace hall with stone terrace, colonnade and double-eaved roof. */
function hall(B, m, w, d, key, glow, floors = 2) {
  B.add('marble', box(w + 4, 1, d + 4, 0.08), mul(m, place(0, 0.5, 0))); B.add('marble', box(w + 2.4, 0.8, d + 2.4, 0.08), mul(m, place(0, 1.4, 0))); railing(B, mul(m, place(0, 1, d / 2 + 1.8)), w + 3.4); steps(B, mul(m, place(0, 0, d / 2 + 1.6)), 3.4, 6, 0.3, 0.32); let y = 1.8, W = w, D = d;
  for (let f = 0; f < floors; f++) { const H = f ? 1.7 : 3.6; B.add('lacquer', box(W * 0.8, H, D * 0.72, 0.03), mul(m, place(0, y + H / 2, 0)), 0xf0d8c8); const n = Math.round(W / 2.1); for (let i = 0; i <= n; i++) for (const s of [1, -1]) column(B, mul(m, place(-W / 2 + 0.3 + ((W - 0.6) * i) / n, y, s * (D / 2 - 0.3))), H, 0.2); for (let i = 0; i < n; i++) { const x = -W / 2 + 0.3 + ((W - 0.6) * (i + 0.5)) / n; if (Math.abs(x) < W * 0.4) { shade(B,'glowG',new T.PlaneGeometry(.85,H*.55),mul(m,place(x,y+H*.45,D*.36+.04)),4,true); for (const q of [-0.22, 0, 0.22]) B.add('wood', box(0.05, H * 0.56, 0.08, 0.01), mul(m, place(x + q, y + H * 0.45, D * 0.36 + 0.04))); B.add('gold', box(0.95, 0.07, 0.1, 0.02), mul(m, place(x, y + H * 0.74, D * 0.36 + 0.04))); } } B.add('gold', box(W, 0.16, D, 0.03), mul(m, place(0, y + H - 0.05, 0))); for (let i = 0; i < n * 2; i++) for (const s of [1, -1]) B.add('roofG', box(0.3, 0.24, 0.5, 0.02), mul(m, place(-W / 2 + (W * (i + 0.5)) / (n * 2), y + H + 0.14, s * (D / 2 + 0.06))), 0x77c6a8); y += H + 0.3; roof(B, mul(m, place(0, y, 0)), W, D, f === floors - 1 ? 2.3 : 1.15, { key, over: 2, ridge: f === floors - 1 ? 0.5 : 0.62, up: 0.7 }); y += f === floors - 1 ? 0 : 0.95; W *= 0.74; D *= 0.7; }
  B.add(glow, crystalGeo(0.3, 1, 6), mul(m, place(0, y + 2.4, 0)));
}
function pagoda(B,m,r,floors,key) {
  const at=(...a)=>mul(m,place(...a));
  B.add('marble',prism(8,r*1.5,r*1.4,.8),at(0,.4,0));
  B.add('gold',prism(8,r*1.43,r*1.39,.085),at(0,.78,0));
  let y=.8;
  const windowFrame=box(.056,.68,.054,0);
  const lattice=box(.025,.56,.037,0);
  for(let f=0;f<floors;f++){
    const R=r*(1-f*.11),H=1.5-f*.08;
    B.add('lacquer',prism(8,R*.78,R*.76,H),at(0,y+H/2,0),0xa89488);
    B.add(key,prism(8,R*.89,R*.86,.21),at(0,y+.108,0));
    for(let i=0;i<8;i++){
      const a=((i+.5)/8)*Math.PI*2;
      const frame=mul(at(0,y+H*.53,0,a),place(0,0,R*.728,0,[Math.min(1,R*1.12),1,1]));
      const face=(x,h,z)=>mul(frame,place(x,h,z));
      B.add('glowG',box(.407,.56,.035,0),face(0,0,0));
      for(const s of [-1,1]){
        B.add('gold',windowFrame,face(s*.235,0,.014));
        B.add('wood',lattice,face(s*.07,0,.026));
        B.add('gold',box(.55,.055,.096,0),face(0,s*.305,0));
      }
      B.add('wood',box(.44,.036,.066,0),face(0,.119,.023));
    }
    y+=H;
    octRoof(B,at(0,y,0),R*1.3,.75,{key,up:.32,top:R*.5,carved:f<2});
    y+=.62;
  }
  B.add('gold',lathe([[0,0],[.28,.1],[.12,.4],[.24,.7],[.07,1],[.03,1.9],[0,2]],10),at(0,y,0));
  for(const h of [.44,.77,1.1,1.37])B.add('gold',prism(8,.48-h*.19,.37-h*.19,.063),at(0,y+h,0));
  B.add('glowG',new T.SphereGeometry(.136,10,6),at(0,y+1.79,0));
}
function arch(B, m, w, h, key) { for (const s of [1, -1]) { column(B, mul(m, place(s * w * 0.5, 0, 0)), h, 0.28); column(B, mul(m, place(s * w * 0.82, 0, 0)), h * 0.72, 0.22); roof(B, mul(m, place(s * w * 0.68, h * 0.78, 0)), w * 0.36, 1, 0.6, { key, over: 0.5, up: 0.35 }); B.add('lacquer', box(w * 0.36, 0.3, 0.26), mul(m, place(s * w * 0.66, h * 0.66, 0))); } B.add('lacquer', box(w * 1.06, 0.4, 0.32), mul(m, place(0, h * 0.8, 0))); B.add('lacquer', box(w * 1.06, 0.3, 0.28), mul(m, place(0, h, 0))); B.add('roofG', box(w * 0.4, h * 0.14, 0.16), mul(m, place(0, h * 0.9, 0)), 0x4d8fae); B.add('gold', box(w * 0.43, h * 0.17, 0.1), mul(m, place(0, h * 0.9, 0))); roof(B, mul(m, place(0, h + 0.2, 0)), w * 0.9, 1.3, 1, { key, over: 0.7, up: 0.5 }); }
function bridge(B, m, len, w, rise) { const n = 14; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = (t - 0.5) * len, y = Math.sin(t * Math.PI) * rise, sl = Math.cos(t * Math.PI) * rise * Math.PI / len; B.add('sand', box(len / n * 1.08, 0.34, w, 0.04), mul(m, place(x, y, 0, 0, 1, 0, Math.atan(sl)))); for (const s of [1, -1]) { B.add('marble', box(len / n * 1.04, 0.1, 0.14, 0.02), mul(m, place(x, y + 0.95, s * w * 0.48, 0, 1, 0, Math.atan(sl)))); B.add('marble', box(0.16, 0.95, 0.16, 0.02), mul(m, place(x, y + 0.6, s * w * 0.48))); B.add('marble', new T.SphereGeometry(0.11, 8, 6), mul(m, place(x, y + 1.14, s * w * 0.48))); } } for (const s of [1, -1]) B.add('block', box(1.2, rise + 1.6, w * 1.05, 0.08), mul(m, place(s * len * 0.5, -0.4, 0))); }

/* ---------------- gameplay structures ---------------- */
function petalG(len, w, curl, up) { const nu = 4, nv = len<.8?4:6, pos = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = (i / nu) * 2 - 1, W = w * Math.sin(Math.pow(v, 0.7) * Math.PI * 0.86 + 0.28), a = v * curl * 1.6; pos.push(u * W, Math.sin(a + up) * len * v, Math.cos(a + up) * len * v - u * u * W * 0.35); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b, a, b, a + 1, a + 1, b, b + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }
const lotus = (B, key, m, n, r, len, w, curl, up, off = 0, tint = 0xffffff) => { const g = petalG(len, w, curl, up); for (let i = 0; i < n; i++) B.add(key, g, mul(m, place(0, 0, 0, ((i + off) / n) * Math.PI * 2), place(0, 0, r)), tint); };
/** Lane tower. Three readable masses: a broad stepped foundation, a tapered stone body framed by four buttresses,
    and an open brass claw that cradles the crystal above a single modest eave. */
function towerGeometry(team, tier) {
  const B = new Batch(), k = team ? 'roofR' : 'roofB', g = team ? 'glowR' : 'glowB', s = 1 + (tier - 1) * 0.08, st = team ? 0xe6dcd4 : 0xeef4fa, dk = team ? 0x9a8f88 : 0x8d99a4, M0 = place(0, 0, 0, Math.PI / 8, s), at = (...a) => mul(M0, place(...a)), side = (i, n, o = 0) => { const a = ((i + o) / n) * Math.PI * 2; return mul(place(0, 0, 0, 0, s), place(0, 0, 0, a)); };
  B.add('stone', prism(8, 2.55, 2.42, 0.5), at(0, 0.12, 0), dk); B.add('stone', prism(8, 2.16, 2.06, 0.34), at(0, 0.53, 0), st); B.add('stone', prism(8, 1.74, 1.62, 0.36), at(0, 0.87, 0), dk);
  for (let i = 0; i < 8; i++) B.add(g, box(0.62, 0.035, 0.07, 0.01), mul(side(i, 8), place(0, 0.705, 1.84)));
  B.add('stone', prism(8, 1.24, 0.84, 3), at(0, 2.5, 0), st); B.add('stone', prism(8, 1.4, 1.26, 0.26), at(0, 1.16, 0), st);
  for (let i = 0; i < 4; i++) { const q = side(i, 4, 0.5); B.add('stone', box(0.46, 2.5, 0.62, 0.06), mul(q, place(0, 2.2, 1.14, 0, 1, -0.16)), dk); B.add('stone', box(0.6, 0.5, 0.8, 0.07), mul(q, place(0, 1.2, 1.34)), st); B.add('gold', box(0.54, 0.14, 0.7, 0.04), mul(q, place(0, 3.42, 0.96, 0, 1, -0.16))); B.add('stone', prism(4, 0.3, 0.06, 0.34, Math.PI / 4), mul(q, place(0, 3.64, 0.92)), st);
    const f = side(i, 4); B.add(k, box(0.56, 1.9, 0.08, 0.03), mul(f, place(0, 2.42, 1.0, 0, 1, -0.135))); for (const e of [-1, 1]) B.add('gold', box(0.05, 2, 0.1, 0.02), mul(f, place(e * 0.31, 2.42, 1.01, 0, 1, -0.135))); for (const e of [-1, 1]) B.add('gold', box(0.67, 0.05, 0.1, 0.02), mul(f, place(0, 2.42 + e, 1.01 - e * 0.135, 0, 1, -0.135))); B.add(g, box(0.09, 1.15, 0.05, 0.01), mul(f, place(0, 2.46, 1.045, 0, 1, -0.135))); B.add(g, prism(4, 0.13, 0.13, 0.05, 0).rotateX(Math.PI / 2), mul(f, place(0, 3.16, 0.95, 0, 1, -0.135))); }
  B.add('gold', prism(8, 0.94, 0.94, 0.1), at(0, 4.04, 0)); B.add('stone', prism(8, 0.88, 1.34, 0.42), at(0, 4.28, 0), st); octRoof(B, at(0, 4.52, 0), 2.05, 0.69, { key: k, up: 0.49, top: 0.78, carved:true }); B.add('stone', prism(8, 0.86, 0.74, 0.5), at(0, 5.2, 0), st); B.add('gold', prism(8, 0.84, 0.84, 0.09), at(0, 5.4, 0)); B.add('stone', lathe([[0.74, 0], [0.5, 0.16], [0.2, 0.2], [0, 0.2]], 8), at(0, 5.44, 0, Math.PI / 8), dk);
  const enamel=team?'redGlaze':'blueGlaze';
  const cream=team?new T.Color(1.76,1.15,.84):new T.Color(1.44,1.47,1.40);
  for(let i=0;i<4;i++){
    const q=side(i,4,.5);
    carvedLeaf(B,q,[
      [5.15,.51,.11,.08],[5.52,.99,.39,.19],[6.01,1.28,.32,.15],
      [6.71,1.34,.19,.104],[7.48,1.05,.016,.018]
    ],enamel,0xf4f5fa,g);
    carvedLeaf(B,side(i,4),[
      [1.02,1.19,.16,.08],[1.51,1.43,.38,.17],[2.21,1.37,.29,.16],[2.78,1.19,.023,.022]
    ],'stone',cream);
    const at=(...a)=>mul(q,place(...a));
    B.add('gold',prism(8,.34,.31,.11),at(0,1.53,1.27));
    B.add(enamel,prism(8,.26,.209,1.69),at(0,2.398,1.159,0,1,-.16));
    B.add('gold',prism(8,.235,.248,.13),at(0,3.25,1.036));
    B.add('stone',lathe([[0,-.12],[.53,-.12],[.55,.18],[.47,.29],[.48,.34],[.48,.42],[.38,.63],[.29,.67],[.29,.87],[0,.96]],8),at(0,0,2.11),cream);
    B.add('gold',prism(8,.53,.48,.074),at(0,.215,2.11));
    B.add(enamel,prism(8,.49,.48,.152),at(0,.333,2.11));
    B.add('gold',prism(8,.36,.34,.06),at(0,.76,2.11));
    shade(B,g,lathe([[.247,-.095],[.272,.001],[.217,.095]],8),at(0,.93,2.11),8);
    B.add('gold',prism(8,.25,.14,.138),at(0,1.069,2.11));
    B.add(enamel,prism(8,.166,.01,.26),at(0,1.23,2.11));
    const a=(i+.5)*Math.PI/2;
    aureole(B,at(0,.99,2.14,-a),g,1.59);
  }
  // Silhouettes distinguish the inner towers and the high ground.
  // Each crest has a solid enamel core, gold edge and an inset vein.
  if(tier>=2){
    for(let i=0;i<4;i++){
      const q=side(i,4);
      for(const sign of [-1,1]){
        const a=mul(q,place(sign*.28,0,0,sign*.45));
        carvedLeaf(B,a,[
          [4.88,.98,.11,.08],[5.23,1.26,.22,.16],[5.71,1.66,.19,.16],
          [6.18,1.79,.1,.071],[6.45,1.81,.005,.011]
        ],enamel,cream,'gold');
        B.add('gold',tube([[0,4.91,1.13],[0,5.08,1.48],[0,5.36,1.82],[0,5.86,2.04]],
          .057,12,6,t=>1.32-1.27*t),a);
      }
    }
  }
  if(tier===3){
    for(const [y,r] of [[3.34,1.51],[3.46,1.8],[3.56,1.746]]){
      B.add('gold',prism(8,r,r-.08,.062),at(0,y,0));
    }
    octRoof(B,at(0,3.48,0),1.84,.48,{key:k,up:.34,top:.96,carved:true});
    for(let i=0;i<8;i++){
      const q=side(i,8,.5);
      B.add(g,prism(8,.106,.101,.286),mul(q,place(0,3.22,1.534)));
      B.add('gold',lathe([[0,-.19],[.12,-.02],[.137,.02],[.084,.106],[0,.12]],8),mul(q,place(0,3.024,1.534)));
    }
  }
  aureole(B,at(0,6.39,.24,-Math.PI/8),g,4.68);
  B.add(enamel,lathe([[1.91,.431],[2.05,.496],[1.93,.625],[1.82,.666]],8),M0);
  B.add('gold',lathe([[2.16,.46],[2.165,.505],[2.13,.58]],8),M0);
  B.add('gold',prism(8,1.04,1.19,.12),at(0,4.17,0));
  B.add(enamel,prism(8,1.0,1.2,.255),at(0,4.34,0));
  lotus(B,enamel,at(0,5.2,0),12,.62,.59,.22,.58,.28);
  lotus(B,'gold',at(0,5.18,0),12,.62,.64,.178,.58,.31,.5);
  // Gilt lips, lacquered tile brackets and chimes stay in the same fading
  // batches and collapse with the tower, without adding a single draw.
  B.add('gold', prism(8,2.45,2.43,.057), at(0,.353,0));
  B.add('gold', prism(8,1.82,1.74,.09), at(0,.742,0));
  B.add(k, prism(8,1.73,1.68,.20), at(0,.88,0));
  B.add('gold', prism(8,1.67,1.61,.068), at(0,1.029,0));
  B.add(k, prism(8,1.43,1.37,.18), at(0,4.40,0));
  // A sunken, luminous oculus, surrounded by an engraved lip.
  B.add(enamel,prism(12,.79,.71,.19),at(0,5.55,0));
  B.add('gold',prism(12,.73,.714,.052),at(0,5.658,0));
  B.add(enamel,prism(12,.627,.598,.063),at(0,5.69,0));
  B.add(g,new T.TorusGeometry(.469,.038,5,24).rotateX(Math.PI/2),at(0,5.723,0));
  B.add('gold',prism(8,.33,.20,.099),at(0,5.751,0));
  B.add(g,prism(8,.179,.19,.056),at(0,5.816,0));
  for (let i=0;i<8;i++) {
    const lamp = mul(side(i,8,.5),place(0,4.31,1.61));
    B.add(g,new T.OctahedronGeometry(.109),mul(lamp,place(0,-.483,0,0,[.66,1.57,.66])));
    B.add('gold', prism(4,.12,.072,.27),lamp);
    B.add(g, prism(6,.065,.085,.15),mul(lamp,place(0,-.18,0)));
    B.add('gold', prism(6,.026,.089,.15),mul(lamp,place(0,-.32,0)));
    const inset = side(i,8);
    B.add('gold', box(.2,.05,.20,.01),mul(inset,place(0,.725,1.84,.785)));
    B.add('gold', box(.56,.04,.042,.01),mul(inset,place(0,.402,2.115)));
    for(const v of [-1,1]) B.add('gold', box(.045,.032,.318,.01),mul(inset,place(v*.42,.394,2.05,v*.34)));
    if(i%2) {
      // Swept enamel vanes tie the core into its four diagonal columns.
      const wing=inset;
      for(const sign of [-1,1]){
        const hook=[[0,3.03,1.2],[sign*.32,3.53,1.36],[sign*.45,3.76,1.56],[sign*.36,4.17,1.7]];
        B.add(enamel,tube(hook,.134,6,5,t=>1.05-.89*t),wing);
        B.add('gold',tube(hook.map(([x,y,z])=>[x,y,z+.061]),.041,6,4,t=>1.24-t),wing);
      }
      B.add('gold', prism(4,.19,.19,.048).rotateX(1.57),mul(inset,place(0,2.77,1.394,0,[1,1.42,1],-.16)));
      B.add(g, prism(4,.115,.115,.056).rotateX(1.57),mul(inset,place(0,2.77,1.41,0,[1,1.42,1],-.16)));
    }
  }
  if (tier>1) for(let i=0;i<4;i++) {
    const q=side(i,4);
    const mount=(y)=>mul(q,place(0,y,1.86));
    B.add(enamel,prism(8,.37,.27,.36),mount(.802));
    B.add('gold',prism(8,.29,.3,.077),mount(.987));
    B.add('stone',prism(8,.27,.23,.13),mount(1.061),cream);
    B.add('gold',prism(8,.245,.24,.036),mount(1.129));
    B.add(team ? 'crysR' : 'crysB',crystalGeo(.17,.83,6),mount(1.15));
  }
  if(tier>2) for(let i=0;i<4;i++) {
    const q=side(i,4,.5);
    B.add('gold',prism(8,.17,.10,.34),mul(q,place(0,1.296,2.11)));
    B.add(enamel,prism(8,.12,.09,.49),mul(q,place(0,1.67,2.11)));
    B.add('gold',prism(8,.19,.05,.36),mul(q,place(0,2.03,2.11)));
  }
  return B.build({ fade: true });
}
function rubbleGeometry(team) { const B = new Batch(), st = team ? 'block' : 'marble'; B.add('block', prism(8, 2.55, 2.42, 0.5), place(0, 0.12, 0, 0.39), 0x8d8c8a); B.add(st, prism(8, 1.8, 1.3, 0.9), place(0, 0.8, 0, 0.39, 1, 0.06, 0.05), 0x8d8880); let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 22; i++) { const a = r() * 6.28, d = 1 + r() * 2.1; B.add(i % 5 ? st : 'gold', box(0.3 + r() * 0.5, 0.25 + r() * 0.4, 0.3 + r() * 0.5), place(Math.cos(a) * d, 0.25 + (d < 1.6 ? 0.9 : 0), Math.sin(a) * d, r() * 6, 1, r(), r()), 0x9a9288); } return B.build(); }
/** Sectioned spearleaf. A ridged face, its contrasting spine, and thin
 * raised edge binding all follow the same profile. Rows are height,
 * distance from the axis, half-width and half-thickness. */
function carvedLeaf(B, frame, rows, body, tint, vein='gold') {
  const pts=[], uv=[], indices=[], edgeL=[], edgeR=[], rib=[];
  rows.forEach(([y,z,w,d],i)=>{
    const j=i*4;
    pts.push(-w,y,z, 0,y,z+d, w,y,z, 0,y,z-d);
    // Lay the inlay relative to the centre vein. World projections switch
    // axes on the curved tip and would split the gold design at each facet.
    const middle=.5/6.1, v=(y-rows[0][0])*.37;
    uv.push(middle-.34*w,v,middle,v,middle+.34*w,v,middle,v);
    edgeL.push([-w,y,z]); edgeR.push([w,y,z]); rib.push([0,y,z+d]);
    if(i) for(let v=0; v<4; v++) {
      const a=j+v, b=j+(v+1)%4;
      indices.push(a-4,b-4,a,b-4,b,a);
    }
  });
  const raw=new T.BufferGeometry();
  raw.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  raw.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  raw.setIndex(indices);
  const g=raw.toNonIndexed();
  g.computeVertexNormals();
  B.add(body,g,frame,tint,true);
  const width=rows[1][2]*.082;
  for(const e of [edgeL,edgeR]) B.add('gold',tube(e,width,10,4,t=>1.27-.66*t),frame);
  B.add(vein,tube(rib,width*.82,10,4,t=>.4+Math.sin(t*3.1)),frame);
}

/** The core is suspended in a lotus basin, encircled by six reliquaries
 * and two alternating tiers of carved petals. The dynamic gem, beam and
 * orbital jewellery are attached by World and remain independent. */
function crystalBase(team) {
  const B = new Batch(), g=team?'glowR':'glowB', gem=team?'crysR':'crysB';
  const glaze=team?'redGlaze':'blueGlaze', rock=team?'stone':'jade';
  const teal=team?0xa25742:0x3c7882, dark=team?0x62393c:0x315569;
  const ivory=team?new T.Color(1.65,1.10,.83):new T.Color(1.7,1.25,1.15);
  const gold=team?0xffdb98:0xffefd3;
  const radial=(k,n=6)=>place(0,0,0,Math.PI*2*k/n);
  const mould=(mat,profile,tint,n=48) => B.add(mat,lathe(profile,n),null,tint);
  const orbit=(mat,r,y,thick,tint)=>B.add(mat,
    new T.TorusGeometry(r,thick,6,72).rotateX(Math.PI/2),place(0,y,0),tint);

  // The alternating chamfers catch directional light without an expensive
  // bevel modifier. Dark recesses between them give the terrace weight.
  mould('stone',[[0,-.16],[5.48,-.16],[5.49,.06],[5.37,.14],[5.29,.16],[5.25,.27],[0,.27]],dark,24);
  mould('gold',[[5.45,.08],[5.44,.13],[5.32,.18],[5.23,.19]],gold,24);
  mould(rock,[[5.29,.18],[5.34,.24],[5.28,.35],[4.5,.35],[4.34,.44],[4.32,.57],[3.2,.57]],ivory,24);
  mould(glaze,[[5.15,.353],[4.68,.358],[4.55,.402]],0xeee6d6,24);
  mould('stone',[[4.32,.58],[3.5,.58],[3.4,.74],[0,.74]],teal);
  for(const [r,y,w] of [[5.16,.36,.036],[4.59,.396,.032],[4.29,.58,.043],[3.51,.59,.029]]) {
    orbit('gold',r,y,w,gold);
  }
  orbit(g,4.11,.587,.046);
  mould(rock,[[3.49,.61],[3.5,.82],[3.32,.96],[2.73,1.06],[2.46,1.26],[2.45,1.38],[2.78,1.76],[2.67,1.85],[1.32,1.99],[0,1.99]],0x94a797);
  mould('gold',[[3.51,.73],[3.55,.81],[3.49,.87],[3.31,.94]],gold);
  mould(glaze,[[3.38,.931],[2.64,1.14],[2.53,1.35],[2.6,1.55]],0xffffff);
  orbit('gold',2.51,1.34,.074);
  orbit('gold',2.714,1.844,.067);
  orbit(g,1.82,1.974,.102);
  mould('gold',[[1.55,1.89],[1.44,2.07],[.88,2.21],[.68,2.44],[0,2.48]],0xb4805c,18);
  orbit(g,.91,2.225,.077);

  // Engraved stars and the amber and
  // jade ribs of the submerged lotus are all in the original material batches.
  for(let i=0;i<24;i++){
    const q=radial(i+.5,24);
    const at=(...a)=>mul(q,place(...a));
    B.add('gold',box(.378,.035,.378,0),at(0,.372,4.88,.785),gold);
    B.add(glaze,box(.265,.037,.265,0),at(0,.387,4.88,.785));
    B.add(i%2?g:'gold',box(.14,.047,.14,0),at(0,.4,4.88,.785));
    for(const sign of [-1,1]){
      B.add('gold',box(.39,.033,.037,0),at(sign*.388,.366,4.886,sign*.25),gold);
    }
    // Petal-shaped chasing across the ring of blue enamel.
    const line=[[0,.61,4.03],[.29,.615,3.88],[.35,.62,3.72],[.14,.619,3.56],[0,.613,3.81]];
    for(const sign of [1,-1]) B.add('gold',tube(line.map(([x,y,z])=>[x*sign,y,z]),.027,7,4),q);
    B.add(g,box(.1,.045,.1,0),at(0,.613,3.89,.785));
    if(i%2===1) continue;
    B.add('gold',box(.13,.051,.79,0),at(0,.606,3.90));
    B.add(rock,box(.25,.062,.61,.017),at(0,.63,3.81),ivory);
  }
  lotus(B,'gold',place(0,1.52,0),18,1.44,1.60,.407,.4,.24);
  lotus(B,glaze,place(0,1.47,0),18,1.5,1.54,.403,.37,.22,.5);
  lotus(B,rock,place(0,.91,0),18,2.72,1.12,.48,.44,.17,.5,ivory);
  for(let i=0;i<6;i++){
    const q=radial(i+.5), z=4.41, main=i%2;
    const at=(...a)=>mul(q,place(...a));
    const cradle=mul(q,place(0,0,0,0,[1,main?.88:1,1]));
    carvedLeaf(B,cradle,[
      [.84,2.64,.26,.17],[1.46,3.35,.79,.35],[2.54,3.66,.62,.3],
      [3.71,3.66,.44,.22],[4.82,3.25,.32,.18],[5.99,2.48,.025,.02]
    ],glaze,0xf1f3fa,g);
    for(const d of [-1,1]){
      const curling=[[0,2.03,3.81],[.26*d,2.52,3.87],[.48*d,2.87,3.76],
        [.27*d,3.17,3.86],[.20*d,3.06,3.90],[.28*d,3.02,3.86]];
      B.add('gold',tube(curling,.046,11,5,t=>1.1-.42*t),cradle);
    }
    const ring=mul(cradle,place(0,2.77,3.96,0,[1,1.4,1]));
    B.add('gold',prism(4,.46,.46,.094).rotateX(Math.PI/2),ring,gold);
    B.add(rock,prism(4,.35,.35,.105).rotateX(Math.PI/2),mul(ring,place(0,0,.02)),teal);
    B.add(g,prism(4,.18,.18,.145).rotateX(Math.PI/2),mul(ring,place(0,0,.031)));
    B.add('gold',tube([[0,4.6,3.32],[0,5.91,2.54],[0,6.45,2.42]],.087,8,6,t=>1.3-t),cradle);
    const cheek=radial(i);
    carvedLeaf(B,cheek,[
      [.87,2.62,.21,.18],[1.39,3.16,.58,.22],[1.94,3.38,.67,.25],
      [2.34,3.61,.38,.14],[2.77,3.87,.015,.008]
    ],rock,ivory);
    // Inner ring of translucent rising buds.
    B.add(gem,crystalGeo(.46,main?2.78:2.48,6),mul(cheek,place(0,1.56,1.23,0,1,.31)));
    // Small ceremonial altars, gold-tipped brackets at their shoulders.
    B.add('stone',lathe([[0,.23],[.78,.23],[.81,.5],[.68,.63],[.6,.68],[.58,.81],[.65,.87],[.62,.96],[0,.96]],8),at(0,0,z),dark);
    B.add('gold',prism(8,.73,.72,.083),at(0,.633,z),gold);
    B.add('gold',prism(8,.64,.66,.057),at(0,.939,z));
    B.add(g,prism(8,.51,.53,.07),at(0,.982,z));
    B.add(gem,crystalGeo(.297,1.39,6),at(0,.87,z));
    for(const d of [-1,1]){
      B.add('gold',tube([[d*.28,.97,z],[d*.46,1.25,z],[d*.34,1.72,z],[d*.25,1.91,z]],.052,7,5,t=>1.44-1.3*t),q);
    }
    const p = new T.Vector3(0,1.12,z).applyMatrix4(q);
    aureole(B,place(p.x,p.y,p.z),g,2.25);
  }
  aureole(B,place(0,3.56,.45),g,9.4);
  aureole(B,place(0,6.4,.39),g,6.8);
  return B.build({fade:true});
}

return {crystalMat,aureole,mats,fadeMats,Batch,place,mul,box,lathe,cyl,prism,tube,crystalGeo,roof,bracket,octRoof,column,dragonColumn,lantern,steps,railing,hall,pagoda,arch,bridge,towerGeometry,rubbleGeometry,crystalBase};
})();
const {occUniforms,occlude,OCC_HEAD} = (() => {
/** Clean see-through treatment: scenery standing between the camera and a visible hero thins out smoothly.
    With MSAA the fade is resolved through sample coverage, so there is no screen-door pattern. */

const OCC_HEAD = /* glsl */`uniform vec4 uOcc[4]; uniform float uMsaa; float occIgn(){ return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); }
 float occFade(vec3 p, float lo){
   vec3 delta=p-cameraPosition;
   float f=1.;
   // A third-person tower cutaway can pass through the lens. Fade the
   // near shell too, where the projected hero mask starts too far away.
   // Other views never raise the weight above one.
   if(uOcc[0].w>1.){
     float nearLens=1.-smoothstep(.52,2.4,dot(delta,delta));
     f-=nearLens*smoothstep(1.,1.10,uOcc[0].w);
   }
   for(int i=0;i<4;i++){
     if(uOcc[i].w<=0.||p.y<uOcc[i].y+1.25) continue;
     vec3 a=uOcc[i].xyz+vec3(0.,1.1,0.)-cameraPosition;
     float t=dot(delta,a)/max(dot(a,a),.0001);
     if(t>.08&&t<.965) f=min(f,mix(1.,mix(lo,1.,smoothstep(1.5,3.3,length(delta-a*t))),uOcc[i].w));
   }
   return max(0.,f);
 }
 void occApply(inout vec4 c, float f){ if(f>.995) return; float n=occIgn(); if(uMsaa<.5){ if(f<n) discard; return; } float a=floor(f*4.+n)*.25; if(a<.2) discard; c.a*=a; }`;
const occUniforms = (u) => { u.uOcc = shared.occ; u.uMsaa = shared.msaa; };
function occlude(mat, key, lo = 0.16) {
  const prev = mat.onBeforeCompile; mat.alphaToCoverage = true;
  mat.onBeforeCompile = (s, r) => { prev?.call(mat, s, r); occUniforms(s.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWP=(modelMatrix*wq).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; ${OCC_HEAD}`).replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.a=1.; occApply(gl_FragColor, occFade(vWP, ${lo.toFixed(2)}));`); };
  mat.customProgramCacheKey = () => 'occ-' + key; return mat;
}

return {occUniforms,occlude,OCC_HEAD};
})();
__wildOcclude = occlude;
const {leafTexture,woodGeometry,barkMaterial} = (() => {
/** Canopy sprays painted once, with connected twigs, venation, cupped
 * petals, stamens and small buds. All colour stops are in sRGB. */




function leafTexture(kind) {
  const bloom = kind === 'sakura', pine = kind === 'pine';
  const R = new Rand(pine ? 73 : bloom ? 55 : 67);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = bloom ? 1024 : 768;
  const g = canvas.getContext('2d');
  g.translate(canvas.width / 2, canvas.height / 2);
  g.scale(canvas.width / 512, canvas.width / 512);
  const line=(x,y,u,v,w,color)=>{
    g.strokeStyle=color;g.lineWidth=w;
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  };
  const leaf=(x,y,a,l,w)=>{
    g.save();g.translate(x,y);g.rotate(a);
    const fill=g.createLinearGradient(0,-w*.5,0,w*.6);
    fill.addColorStop(0,bloom?'#e6bc86':'#d9e693');
    fill.addColorStop(.48,bloom?'#a78965':'#99c686');
    fill.addColorStop(.5,bloom?'#74595a':'#548275');
    fill.addColorStop(1,bloom?'#ccb581':'#acd484');
    g.fillStyle=fill;g.beginPath();g.moveTo(0,0);
    g.bezierCurveTo(l*.29,-w,l*.51,-w*.47,l,-w*.19);
    g.bezierCurveTo(l*.6,w*.68,l*.29,w*.74,0,0);g.fill();
    line(0,0,l*.87,-w*.1,.72,'#f8ffa3bd');
    if(!pine)for(let i=0;i<4;i++){
      const p=.15+i*.14;
      for(const s of [-1,1])line(p*l,-p*w*.1,(p+.19)*l,w*(.36*s-.05),.55,'#efecbb80');
    }
    g.restore();
  };
  function flower(x,y,r) {
    g.save();g.translate(x,y);g.rotate(R.r(0,6.28));
    g.scale(r,r*R.r(.58,1));
    const f=g.createRadialGradient(.08,.02,0,0,0,1.2);
    f.addColorStop(0,'#af275b');f.addColorStop(.3,'#f980a9');
    f.addColorStop(.67,R.pick(['#ffc2d9','#ffe0da','#ffcee4']));
    f.addColorStop(.96,'#fff9ec');f.addColorStop(1,'#ffe2e8');
    for(let i=0;i<5;i++){
      g.rotate(1.2566);g.fillStyle=f;
      g.beginPath();g.moveTo(0,0);
      g.bezierCurveTo(.69,-.84,1.46,-.36,1.04,0);
      g.bezierCurveTo(1.39,.43,.5,.71,0,0);
      g.fill();
      line(.1,0,.91,.04,.024,'#fff2ea98');
      line(.17,0,.75,-.2,.019,'#d8448080');
      line(.16,0,.78,.21,.015,'#db729188');
      line(0,0,.33,.05,.034,'#fffbc7');
      g.fillStyle='#fff09e';g.beginPath();g.arc(.33,.05,.065,0,6.284);g.fill();
    }
    g.restore();
  }
  for(let i=0;i<(pine?23:16);i++){
    const a=i*2.4+R.r(-.16,.16),l=R.r(126,pine?212:198);
    g.save();g.rotate(a);g.globalAlpha=1;
    const k=R.r(-.2,.2);
    line(0,0,l,l*k,2.7,pine?'#574a45':'#754953');
    for(let j=0;j<(pine?22:9);j++){
      const t=(j+1)/ (pine?23:10),x=t*l,y=k*x;
      for(const s of [-1,1]){
        const dir=s*R.r(.4,1.43);
        if(!bloom || R.n()<.27)
          leaf(x,y,dir,pine?R.r(17,37):R.r(36,57),pine?R.r(4.1,8.7):R.r(21,30));
      }
      if(!bloom)continue;
      const u=x+R.r(-7,24),v=y+R.r(-42,42);
      line(x,y,u,v,1.65,'#b96a74');
      flower(u,v,R.r(10.5,24.5));
      if(R.n()<.55)flower(x,y,R.r(8,17));
      if(j===8)flower(x+12,y,10);
    }
    g.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace; texture.anisotropy=4;
  return texture;
}

// Keep bark grain parallel to the limb. Crease the silhouette around
// buttresses, blend normals at the cylindrical seam and stain the root.
function woodGeometry(g, index) {
  const {position:p,uv}=g.attributes;
  const {radialSegments:n,tubularSegments:m,path,radius}=g.parameters;
  const col=[],len=path.getLength();
  for(let i=0;i<=m;i++){
    const t=i/m,mid=path.getPointAt(t);
    for(let j=0;j<=n;j++){
      const v=i*(n+1)+j,a=(j%n)*2*Math.PI/n;
      const y=p.getY(v),flute=Math.cos(4*a+t*2)+.6*Math.sin(3*a-t*3+index);
      const root=1-smooth(.05,.95,y);
      const size=1+flute*(.048+root*.095)+root*.26;
      p.setXYZ(v,mid.x+(p.getX(v)-mid.x)*size,mid.y+(y-mid.y)*size,mid.z+(p.getZ(v)-mid.z)*size);
      const light=(.83+.13*flute)*(1-.37*root);
      col.push(light*(1-root*.37),light*(1+.47*root),light*(1+.24*root));
      uv.setXY(v,j/n+index*.141,(1-t)*len/Math.max(.65,radius*6.28)+index*.227);
    }
  }
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.computeVertexNormals();
  const normal=g.attributes.normal,avg=new T.Vector3(),b=new T.Vector3();
  for(let i=0;i<=m;i++){
    const v=i*(n+1);
    avg.fromBufferAttribute(normal,v).add(b.fromBufferAttribute(normal,v+n)).normalize();
    normal.setXYZ(v,avg.x,avg.y,avg.z);
    normal.setXYZ(v+n,avg.x,avg.y,avg.z);
  }
  return g;
}

function barkMaterial() {
  const mat=AS.pbr('bark',{vertexColors:true,color:0xddc8b6,ns:1.15});
  const base=mat.onBeforeCompile;
  mat.onBeforeCompile=(s,r)=>{
    base.call(mat,s,r);
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float tufts = texture2D(map, vMapUv*2. + .41).g;
      float moss = smoothstep(.28,.58,tufts + (vColor.g-vColor.r)*.73);
      diffuseColor.rgb = mix(diffuseColor.rgb,
        vec3(.153,.31,.093)*(.19+1.45*tufts), moss*.8);
    `);
  };
  return __wildOcclude(mat,'rootBark');
}

return {leafTexture,woodGeometry,barkMaterial};
})();
const {sprayTexture,sprayMesh} = (() => {
/** Painted plant sprays. Each fan is carried on folded strips with a fixed
 * root and a curved tip. A single instance draws the whole tussock. */


function sprayTexture(kind) {
  const reed = kind === 'reed', cane = kind === 'cane';
  const c = document.createElement('canvas');
  c.width = 384; c.height = reed ? 512 : 320;
  const g = c.getContext('2d'), R = new Rand(reed ? 931 : cane ? 434 : 627);
  const h = c.height;
  const blade = (x,y,X,Y,bow,w,tone) => {
    const mid = (x+X)*.5, height = Math.min(y,Y) - bow;
    const gradient = g.createLinearGradient(x,y,X,Y);
    gradient.addColorStop(0, '#364c51');
    gradient.addColorStop(.58, tone);
    gradient.addColorStop(1, reed ? '#f4e58d' : '#cfe68d');
    g.beginPath();
    g.moveTo(x,y);
    g.quadraticCurveTo(mid-w,height-w, X,Y);
    g.quadraticCurveTo(mid+w,height+w, x,y);
    g.fillStyle = gradient; g.fill();
    g.strokeStyle = '#dff59a80'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x,y);
    g.quadraticCurveTo(mid,height,X,Y);
    g.stroke();
  };
  const tones = ['#78a775','#99b568','#659683','#9ebe7e','#aabb6c'];
  if (cane) {
    // Curved twigs carry alternating pendant leaves. The main stem passes
    // through the centre so its attachment holds at any viewing angle.
    for(let j=0;j<6;j++){
      const s = j%2 ? -1 : 1, dy = (j/2-1)*62;
      const x = 192+s*R.r(96,138), y = 117+dy;
      g.strokeStyle='#637a3d'; g.lineWidth=3.2; g.beginPath();
      g.moveTo(192,160);g.quadraticCurveTo(192+s*92, 89+dy, x,y);g.stroke();
      for(let i=0;i<10;i++){
        const t = (i+1)*.095, X = 192+(x-192)*t, Y = 160+(y-160)*t-38*t*(1-t);
        blade(X,Y, X+s*R.r(-35,52),Y+R.r(41,108),R.r(-16,32),R.r(9,19),R.pick(tones));
      }
    }
  } else {
    for (let i=0;i<(reed?24:35);i++){
      const dx = R.r(-1,1), x = 192+dx*104;
      const X = 192+dx*148+R.r(-42,42), Y=h*R.r(.14,.6)+Math.abs(dx)*h*.18;
      blade(x,h+14,X,Y,R.r(5,40),R.r(13,28),R.pick(tones));
    }
    if (reed) {
      for(let j=0;j<2;j++){
        const x = R.r(67,307), y=R.r(96,135);
        g.beginPath();g.moveTo(192,h);g.quadraticCurveTo(x,y+80,x,y-55);
        g.strokeStyle='#97a862';g.lineWidth=3;g.stroke();
        for(let k=0;k<24;k++){
          const d=y-2.5*k;
          blade(x,d,x+(k%2?-1:1)*R.r(5,16),d-R.r(15,31),8,9,'#f5d295');
        }
      }
    }
  }
  const texture = new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

function sprayMesh(reed) {
  const R = new Rand(178), p=[], n=[], uv=[], index=[], color=[];
  const count = reed ? 8 : 4;
  for(let i=0;i<count;i++){
    const a=i*2.4, c=Math.cos(a), s=Math.sin(a);
    const spread=reed ? .37 : .18, r=spread*Math.sqrt(i/count);
    const height=(reed?1.94:.54)*R.r(.75,1.22), width=reed ? .68 : .49;
    const base=p.length/3;
    for(const t of [0,.56,1]){
      const d = r+height*t*t*R.r(.22,.42);
      for(const v of [-1,1]){
        const b=v*width*(.6+.4*t);
        p.push(c*d-s*b,height*t-.04,s*d+c*b);
        n.push(c*.45-s*v*.18,.88,s*.45+c*v*.18);
        uv.push(v*.5+.5,t);
        color.push(.28+t*.85,.47+t*.58,.72+t*.28);
      }
    }
    for(const k of [base,base+2]) index.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const geom=new T.BufferGeometry();
  for(const [name,values] of Object.entries({position:p,normal:n,uv,color})){
    geom.setAttribute(name,new T.Float32BufferAttribute(values,name==='uv'?2:3));
  }
  geom.setIndex(index);
  return geom;
}

return {sprayTexture,sprayMesh};
})();
const {LOOKS,palette} = (() => {
/** Visual identity per hero. `p` = palette: main, sub, trim, dark, hair, hair2, glow, skin. Skins override palette entries. */
const LOOKS = {
  lingxiao: { sex: 'm', top: 'armor', scale: 1.04, sk: { len: 0.72, flare: 0.13, tasset: 0.27 }, cp: { len: 1.05, w1: 0.36 }, pauldron: 'dragon', crown: 'guan', crownY: 0.165, weapon: 'spear', dress: { pat: 'skirt' }, hairdo: { src: { spiky: {} }, tail: { y: 0.2, z: -0.07, len: 0.62, n: 24 }, side: 0.14, tip: 0.3 }, face: { BRW_Angry: 0.45, EYE_Angry: 0.35 }, make: { mark: 'flame', ms: 0.8 },
    p: { main: '#1d8ca0', sub: '#f1f4f2', trim: '#eab549', dark: '#16404e', hair: '#1b1a22', hair2: '#2b4450', glow: '#4ff0ff', skin: '#ffffff' },
    skins: [{ name: '苍龙战将' }, { name: '赤霄龙将', p: { main: '#b3261e', sub: '#2a1c1e', trim: '#f2c25a', dark: '#4a1210', hair: '#2a1512', hair2: '#8a2a1a', glow: '#ff8a3c' } }, { name: '白龙吟雪', p: { main: '#dfe9f2', sub: '#6f9ed0', trim: '#c9d6e4', dark: '#5a7090', hair: '#e8eef5', hair2: '#a9c6e6', glow: '#9fdcff' } }] },
  yueying: { sex: 'f', top: 'fitted', scale: 1.0, sk: { len: 0.62, flare: 0.12 }, scarf: 1, pauldron: 'blade', crown: 'moon', crownY: 0.17, mask: 1, weapon: 'daggers', dress: { pat: 'brocade', greave: 1 }, hairdo: { src: { short: { skip: [51, 52, 56, 64] } }, tail: { y: 0.2, z: -0.075, len: 0.85, n: 26, w: 1.1 }, tip: 0.5 }, face: { var_Vita: 1, EYE_Angry: 0.5, BRW_Angry: 0.3 }, make: { mark: 'moon', shadow: '#6a3fb0', sa: 0.5 },
    p: { main: '#4a3580', sub: '#1c1830', trim: '#cfd6f2', dark: '#15121f', hair: '#2a2140', hair2: '#8c6be0', glow: '#b78bff', skin: '#fff4f0' },
    skins: [{ name: '无声之刃' }, { name: '绯月', p: { main: '#8c1f3c', sub: '#1d1016', trim: '#f0b7a0', dark: '#1a0d12', hair: '#1c1014', hair2: '#b0304a', glow: '#ff5c86' } }, { name: '霜月银刃', p: { main: '#b9c9de', sub: '#38506e', trim: '#f4f8ff', dark: '#2a3c55', hair: '#dfe7f3', hair2: '#a9b9e8', glow: '#9fd0ff' } }] },
  xingli: { sex: 'f', top: 'robe', scale: 1.0, sk: { len: 1.0, flare: 0.2, over: 1 }, sleeve: 0.3, ribbon: 1, crown: 'star', crownY: 0.17, weapon: 'starstaff', orb: 'star', dress: { pat: 'star' }, hairdo: { src: { long: { skip: [46, 47] } }, back: 0.62, side: 0.2, tip: 0.5 }, face: { var_sendagaya_shino: 1, EYE_Joy: 0.05, MTH_Fun: 0.25 }, make: { mark: 'star', shadow: '#5a78d8' },
    p: { main: '#eaf0ff', sub: '#3557b8', trim: '#f3cf74', dark: '#22367e', hair: '#3a4f9c', hair2: '#8fb4ff', glow: '#8ec4ff', skin: '#fff6f2' },
    skins: [{ name: '观星少女' }, { name: '樱落星河', p: { main: '#fff0f5', sub: '#d8608c', trim: '#f6d58a', dark: '#8a3560', hair: '#6a3348', hair2: '#ffb0cc', glow: '#ff9fd0' } }, { name: '永夜星使', p: { main: '#2a2352', sub: '#6a3fb0', trim: '#e0c070', dark: '#15102e', hair: '#d9d2f5', hair2: '#9a86e8', glow: '#c49bff' } }] },
  zhuguang: { sex: 'm', top: 'light', scale: 1.02, sk: { len: 0.6, flare: 0.12 }, cp: { len: 0.72, w1: 0.3, med: 0 }, pauldron: 'leaf', crown: 'band', crownY: 0.135, weapon: 'bow', quiver: 1, dress: { pat: 'brocade' }, hairdo: { src: { curl: {} }, tail: { y: 0.1, z: -0.115, len: 0.42, n: 16, w: 0.85 }, side: 0.12, tip: 0.35 }, face: { var_sakurada: 1, MTH_Fun: 0.35 }, make: { iris: '#4ac07a' },
    p: { main: '#f0e6c8', sub: '#3d8a5e', trim: '#e8ae3c', dark: '#5a4426', hair: '#5a3a1e', hair2: '#a9743a', glow: '#ffd35a', skin: '#ffffff' },
    skins: [{ name: '晨曦神射' }, { name: '青林游侠', p: { main: '#2f7a56', sub: '#e4ead0', trim: '#c9b25c', dark: '#1d3d2c', hair: '#23201c', hair2: '#3d5a44', glow: '#8dffb0' } }, { name: '落日孤星', p: { main: '#3b2d55', sub: '#e07a3c', trim: '#f2c060', dark: '#231a35', hair: '#d8b070', hair2: '#f08a4a', glow: '#ff9c4a' } }] },
  zhenyue: { sex: 'm', top: 'armor', scale: 1.16, sk: { len: 0.66, flare: 0.16, tasset: 0.32 }, cp: { len: 0.95, w1: 0.4 }, fur: 1, pauldron: 'heavy', crown: 'horn', crownY: 0.15, weapon: 'hammer', shield: 1, dress: { pat: 'skirt' }, hairdo: { src: { spiky: {} }, bun: [[0, 0.235, -0.05, 0.05]], beard: 1, side: 0.12, tip: 0.2 }, face: { BRW_Angry: 0.8, EYE_Angry: 0.6, MTH_Angry: 0.3 }, make: { scar: 1 },
    p: { main: '#b07a2e', sub: '#31564a', trim: '#f0cb70', dark: '#3a2c1c', hair: '#33241a', hair2: '#5a3d26', glow: '#ffbf4d', skin: '#ead0bb' },
    skins: [{ name: '不动山神' }, { name: '玄铁镇关', p: { main: '#4a525e', sub: '#7a1f1c', trim: '#c9ced6', dark: '#23272e', hair: '#17181b', hair2: '#3a3d44', glow: '#ff6a3c' } }, { name: '翡翠岳灵', p: { main: '#2f9a78', sub: '#e9e3c8', trim: '#f2d67c', dark: '#184a3c', hair: '#e6e2d2', hair2: '#9fd0b0', glow: '#6affc0' } }] },
  lingxi: { sex: 'f', top: 'robe', scale: 1.0, sk: { len: 1.02, flare: 0.22, over: 1 }, sleeve: 0.34, ribbon: 1, crown: 'lotus', crownY: 0.15, weapon: 'lotus', orb: 'water', dress: { pat: 'wave' }, hairdo: { src: { twin: { skip: [0, 1, 2, 3, 4, 5, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65] } }, back: 0.8, side: 0.24, bun: [[0.062, 0.205, -0.03, 0.036], [-0.062, 0.205, -0.03, 0.036]], tip: 0.6 }, face: { EYE_Sorrow: 0.12, BRW_Sorrow: 0.2, MTH_Fun: 0.35 }, make: { mark: 'lotus', shadow: '#3ab0a8', sa: 0.28 },
    p: { main: '#c9f5ee', sub: '#2aa79c', trim: '#f3d9a0', dark: '#176a70', hair: '#1f5a66', hair2: '#6fe0d8', glow: '#66ffe6', skin: '#fff8f4' },
    skins: [{ name: '沧海歌者' }, { name: '粉荷听雨', p: { main: '#ffe6ee', sub: '#e07f9f', trim: '#f2d9a0', dark: '#a04a6a', hair: '#4a2a3a', hair2: '#f0a0c0', glow: '#ffb0d0' } }, { name: '鎏金海后', p: { main: '#1f3f7a', sub: '#e6b64a', trim: '#ffdf8a', dark: '#132650', hair: '#e8d9a8', hair2: '#f7f0d0', glow: '#7fd8ff' } }] },
  yanhuang: { sex: 'f', top: 'robe', scale: 1.02, sk: { len: 0.98, flare: 0.2, open: 0.6, over: 1 }, sleeve: 0.26, feathers: 1, pauldron: 'feather', crown: 'phoenix', crownY: 0.155, weapon: 'fan', dress: { pat: 'flame' }, hairdo: { src: { wave: { skip: [42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59] } }, tail: { y: 0.195, z: -0.07, len: 0.8, n: 24, w: 1.15 }, side: 0.22, tip: 0.6 }, face: { var_Victoria_Rubin: 1, EYE_Angry: 0.35, BRW_Angry: 0.2, MTH_Fun: 0.3 }, make: { mark: 'flame', ms: 1.1, shadow: '#d8401a', sa: 0.5, lip: '#c01828' },
    p: { main: '#c22a1c', sub: '#f7a43a', trim: '#ffd36a', dark: '#5c120e', hair: '#2a1010', hair2: '#d8481e', glow: '#ff8a2c', skin: '#fff3ec' },
    skins: [{ name: '涅槃凤女' }, { name: '冰翎青鸾', p: { main: '#2a78b8', sub: '#bfe9ff', trim: '#e6f4ff', dark: '#173e6a', hair: '#dcecf8', hair2: '#7fc4f0', glow: '#6fd0ff' } }, { name: '墨羽玄凰', p: { main: '#2a1f30', sub: '#a0307a', trim: '#e0b060', dark: '#140e18', hair: '#16101a', hair2: '#8a2a6a', glow: '#ff5ac0' } }] },
  jianchen: { sex: 'm', top: 'robe', scale: 1.04, sk: { len: 0.98, flare: 0.14, open: 0.35 }, sleeve: 0.26, cp: { len: 1.0, w1: 0.32, med: 0 }, crown: 'guan', crownY: 0.165, weapon: 'jian', orb: 'swords', dress: { pat: 'bamboo' }, hairdo: { src: { spiky: {} }, back: 0.72, bun: [[0, 0.232, -0.05, 0.034]], side: 0.24, tip: 0.35 }, face: { EYE_Angry: 0.25, BRW_Angry: 0.15 }, make: { mark: 'drop', iris: '#4aa8e0' },
    p: { main: '#f4f7fb', sub: '#7fb0d8', trim: '#b9cfe2', dark: '#3f5f86', hair: '#1a1c26', hair2: '#34405c', glow: '#8fe4ff', skin: '#ffffff' },
    skins: [{ name: '御剑谪仙' }, { name: '墨竹剑客', p: { main: '#23292a', sub: '#4f8a68', trim: '#9fc8a8', dark: '#101414', hair: '#0f1012', hair2: '#26352c', glow: '#7dffae' } }, { name: '赤血剑魔', p: { main: '#5a0f16', sub: '#17080a', trim: '#e07a4a', dark: '#1c0608', hair: '#d8d0d0', hair2: '#a03030', glow: '#ff4a3a' } }] },
  leisun: { sex: 'f', top: 'fitted', scale: 1.01, sk: { len: 0.46, flare: 0.14 }, cp: { len: 0.7, w1: 0.24, split: 1, med: 0 }, pauldron: 'blade', crown: 'wing', crownY: 0.15, weapon: 'crossbow', dress: { pat: 'flame', greave: 1 }, hairdo: { src: { twin: { skip: [0, 1, 2, 3, 4, 5] } }, len: 1.9, side: 0.14, tip: 0.5 }, face: { var_Vita: 0.6, MTH_Fun: 0.5, EYE_Angry: 0.2 }, make: { mark: 'bolt', shadow: '#f0a83a', sa: 0.3 },
    p: { main: '#3a3fa0', sub: '#f0f2ff', trim: '#f5d54a', dark: '#1b1d48', hair: '#e8d488', hair2: '#8fa0ff', glow: '#9aa6ff', skin: '#fff4ee' },
    skins: [{ name: '惊霆猎手' }, { name: '赤雷机关师', p: { main: '#a83c1c', sub: '#2a2020', trim: '#e8b45a', dark: '#3a1610', hair: '#4a1c12', hair2: '#e06a3a', glow: '#ff9a5a' } }, { name: '翠羽雷音', p: { main: '#1f8a78', sub: '#eef8ea', trim: '#f2e07a', dark: '#0f4840', hair: '#1e2a2c', hair2: '#4ae0b8', glow: '#7dffd8' } }] },
  xuanming: { sex: 'm', top: 'armor', scale: 1.1, sk: { len: 0.95, flare: 0.15, tasset: 0.24 }, cp: { len: 1.15, w1: 0.4 }, fur: 1, pauldron: 'ice', crown: 'ice', crownY: 0.15, weapon: 'scythe', dress: { pat: 'wave' }, hairdo: { src: { curl: {} }, back: 0.78, side: 0.26, tip: 0.45 }, face: { var_sakurada: 1, EYE_Angry: 0.45, BRW_Angry: 0.3 }, make: { mark: 'ice', shadow: '#5a8ad0', sa: 0.3 },
    p: { main: '#23407e', sub: '#a9d6f2', trim: '#cfe6fa', dark: '#111f42', hair: '#e6eff8', hair2: '#9cc8ee', glow: '#7fe0ff', skin: '#f2f4fb' },
    skins: [{ name: '北境冰皇' }, { name: '幽冥鬼帝', p: { main: '#2a2430', sub: '#4ab08a', trim: '#9fe0c0', dark: '#121016', hair: '#c8d8d0', hair2: '#5ad0a0', glow: '#5affb0' } }, { name: '曜日神皇', p: { main: '#d8dce8', sub: '#c98a2a', trim: '#f5d070', dark: '#6a5230', hair: '#3a2a1c', hair2: '#b08040', glow: '#ffd060' } }] },
};
function palette(id, skin = 0) { const L = LOOKS[id]; return { ...L.p, ...(L.skins[skin]?.p || {}) }; }

return {LOOKS,palette};
})();
const {Gear,paintBody,paintGear,BW,BH,dressUp,WEAPONS,GEO,TR,grid,skirt,crown} = (() => {
/** Painted garments, cloth, armour, hair and weapon geometry for heroes and soldiers. Everything is authored in rest-pose metres. */



const BW = 2048, BH = 1024; const V = (x, y, z) => new T.Vector3(x, y, z), C = (c) => new T.Color(c), TAU = Math.PI * 2;
const mix = (a, b, t) => '#' + C(a).lerp(C(b), t).getHexString(T.SRGBColorSpace), rgba = (c, a) => { const k = C(c).convertLinearToSRGB(); return `rgba(${(k.r * 255) | 0},${(k.g * 255) | 0},${(k.b * 255) | 0},${a})`; };
const lite = (c, t) => mix(c, '#ffffff', t), dark = (c, t) => mix(c, '#000000', t);

/* ---------- 2D painting ---------- */
function cloud(g, x, y, s, col, w = 0.006) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; for (const [dx, r, d] of [[0, 1, 1], [1.5, 0.8, -1], [-1.5, 0.7, 1]]) { g.beginPath(); for (let t = 0; t < 1; t += 0.06) { const a = t * 8 * d + 2, q = s * r * (1 - t * 0.85); const px = x + dx * s + Math.cos(a) * q, py = y + Math.sin(a) * q * 0.8; t ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); } g.beginPath(); g.moveTo(x - s * 2.6, y - s); g.quadraticCurveTo(x, y - s * 1.5, x + s * 2.8, y - s * 0.9); g.stroke(); }
function scales(g, x0, y0, x1, y1, s, col, hi, lo) { g.fillStyle = lo; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); let row = 0; for (let y = y0; y < y1 + s; y += s * 0.72, row++) for (let x = x0 - s + (row % 2) * s * 0.5; x < x1 + s; x += s) { const gr = g.createLinearGradient(x, y - s * 0.6, x, y + s * 0.55); gr.addColorStop(0, hi); gr.addColorStop(0.45, col); gr.addColorStop(1, lo); g.fillStyle = gr; g.beginPath(); g.moveTo(x - s * 0.47, y + s * 0.5); g.lineTo(x - s * 0.47, y - s * 0.1); g.quadraticCurveTo(x, y - s * 0.85, x + s * 0.47, y - s * 0.1); g.lineTo(x + s * 0.47, y + s * 0.5); g.fill(); g.strokeStyle = lo; g.lineWidth = s * 0.06; g.stroke(); } }
function line(g, pts, w, col) { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'butt'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); }
const band = (g, pts, w, P) => { line(g, pts, w, dark(P.trim, 0.45)); line(g, pts, w * 0.82, P.trim); line(g, pts, w * 0.5, P.sub); line(g, pts, w * 0.12, lite(P.trim, 0.3)); };
/** Front (left half) and back (right half) planar projection of the body; returns an alpha sampler used to cull hidden skin. */
function paintBody(cv, L, P, s) {
  const g = cv.getContext('2d', { willReadFrequently: true }), R = new Rand(7), f = L.sex === 'f', st = L.top; g.clearRect(0, 0, BW, BH);
  for (const back of [0, 1]) {
    g.save(); g.beginPath(); g.rect(back ? 1024 : 0, 0, 1024, 1024); g.clip(); g.setTransform(640, 0, 0, -640, (back ? 1024 : 0) + 512, 1024);
    const clothC = st === 'fitted' ? P.dark : st === 'armor' ? P.dark : P.main, lg = g.createLinearGradient(0, 0, 0, 1); const leg = st === 'robe' ? P.sub : P.dark; lg.addColorStop(0, leg); lg.addColorStop(1, dark(leg, 0.15)); g.fillStyle = lg; g.fillRect(-0.4, 0, 0.8, 1.0); // trousers
    for (let i = 0; i < 26; i++) { const x = R.r(-0.24, 0.24), y = R.r(0.1, 0.9); g.strokeStyle = i % 2 ? rgba('#000000', 0.16) : rgba('#ffffff', 0.08); g.lineWidth = R.r(0.004, 0.012); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + R.r(-0.05, 0.05), y + 0.06, x + R.r(-0.06, 0.06), y + R.r(0.1, 0.2)); g.stroke(); }
    const arm = st === 'armor' || st === 'light' ? 0.71 : 0.69, tg = g.createLinearGradient(-0.75, 0, 0.75, 0); const sl = st === 'fitted' ? P.dark : st === 'armor' ? P.sub : P.main; tg.addColorStop(0, dark(sl, 0.12)); tg.addColorStop(0.36, sl); tg.addColorStop(0.5, clothC); tg.addColorStop(0.64, sl); tg.addColorStop(1, dark(sl, 0.12)); g.fillStyle = tg; g.fillRect(-arm, 0.94, arm * 2, 0.66);
    for (let i = 0; i < 34; i++) { const sx = i % 2 ? 1 : -1, x = sx * R.r(0.22, 0.66), y = 1.455; g.strokeStyle = i % 3 ? rgba('#000000', 0.13) : rgba('#ffffff', 0.14); g.lineWidth = R.r(0.004, 0.01); g.beginPath(); g.moveTo(x, y + 0.07); g.quadraticCurveTo(x + R.r(-0.03, 0.03), y, x + R.r(-0.02, 0.02), y - 0.08); g.stroke(); }
    if (st === 'robe' || st === 'light') for (let i = 0; i < 9; i++) cloud(g, R.r(-0.17, 0.17), R.r(1.02, 1.45), 0.014, rgba(P.trim, 0.35), 0.003);
    g.fillStyle = rgba('#000000', 0.2); for (const x of [-0.185, 0.185]) { g.beginPath(); g.ellipse(x, 1.33, 0.02, 0.1, 0, 0, 7); g.fill(); }
    if (st === 'robe') { if (!back) { band(g, [[0.085, 1.57], [0.05, 1.46], [-0.03, 1.25]], 0.05, P); band(g, [[-0.085, 1.57], [-0.05, 1.46], [0.11, 1.04]], 0.056, P); } else { band(g, [[-0.1, 1.5], [0, 1.47], [0.1, 1.5]], 0.05, P); cloud(g, 0, 1.3, 0.04, P.trim, 0.008); }
      for (const x of [-0.665, 0.665]) band(g, [[x, 1.3], [x, 1.6]], 0.05, P); for (const x of [-0.3, 0.3]) line(g, [[x, 1.3], [x, 1.6]], 0.012, P.trim); }
    if (st === 'light') { g.fillStyle = P.sub; g.beginPath(); g.moveTo(-0.13, 1.5); g.lineTo(0.2, 1.5); g.lineTo(0.2, 0.96); g.lineTo(-0.04, 0.96); g.lineTo(0.02, 1.2); g.fill(); band(g, [[-0.14, 1.52], [0.03, 1.2], [-0.03, 0.96]], 0.04, P); line(g, [[0.2, 1.44], [-0.2, 1.06]], 0.034, P.dark); line(g, [[0.2, 1.44], [-0.2, 1.06]], 0.02, dark(P.trim, 0.2)); for (const x of [-0.32, 0.32]) band(g, [[x, 1.3], [x, 1.6]], 0.03, P); for (const x of [-0.6, 0.6]) line(g, [[x, 1.3], [x, 1.6]], 0.12, P.dark); }
    if (st === 'fitted') { g.fillStyle = P.main; g.beginPath(); g.moveTo(-0.15, 1.47); g.quadraticCurveTo(0, 1.36, 0.15, 1.47); g.lineTo(0.2, 1.22); g.quadraticCurveTo(0.12, 1.08, 0.17, 0.95); g.lineTo(-0.17, 0.95); g.quadraticCurveTo(-0.12, 1.08, -0.2, 1.22); g.fill(); line(g, [[-0.15, 1.47], [-0.06, 1.405], [0, 1.39], [0.06, 1.405], [0.15, 1.47]], 0.014, P.trim); line(g, [[-0.19, 1.24], [0, 1.18], [0.19, 1.24]], 0.012, P.trim); line(g, [[0, 1.39], [0, 0.96]], 0.01, P.trim); for (let i = 0; i < 4; i++) { const y = 1.15 - i * 0.045; line(g, [[-0.045, y], [0.045, y - 0.02]], 0.007, P.trim); line(g, [[0.045, y], [-0.045, y - 0.02]], 0.007, P.trim); } for (const x of [-0.27, 0.27, -0.42, 0.42]) line(g, [[x, 1.3], [x, 1.6]], 0.014, P.trim); for (const x of [-1, 1]) { line(g, [[x * 0.05, 0.72], [x * 0.2, 0.66]], 0.025, P.main); line(g, [[x * 0.05, 0.72], [x * 0.2, 0.66]], 0.006, P.trim); } }
    if (st === 'armor') { g.save(); g.beginPath(); g.moveTo(-0.14, 1.5); g.lineTo(-0.07, 1.46); g.quadraticCurveTo(0, 1.43, 0.07, 1.46); g.lineTo(0.14, 1.5); g.lineTo(0.205, 1.4); g.lineTo(0.2, 0.93); g.lineTo(-0.2, 0.93); g.lineTo(-0.205, 1.4); g.closePath(); g.clip(); scales(g, -0.23, 0.92, 0.23, 1.52, 0.034, P.main, lite(P.main, 0.45), dark(P.main, 0.55)); g.restore(); line(g, [[-0.205, 1.4], [-0.14, 1.5], [-0.07, 1.46], [0, 1.44], [0.07, 1.46], [0.14, 1.5], [0.205, 1.4]], 0.02, P.trim);
      const pl = (x) => { const k = x < 0 ? -1 : 1; g.beginPath(); g.moveTo(k * 0.015, 1.41); g.lineTo(k * 0.12, 1.45); g.quadraticCurveTo(k * 0.19, 1.38, k * 0.18, 1.27); g.quadraticCurveTo(k * 0.12, 1.2, k * 0.015, 1.22); g.closePath(); const q = g.createLinearGradient(0, 1.45, 0, 1.2); q.addColorStop(0, lite(P.main, 0.4)); q.addColorStop(0.5, P.main); q.addColorStop(1, dark(P.main, 0.4)); g.fillStyle = q; g.fill(); g.strokeStyle = P.trim; g.lineWidth = 0.013; g.stroke(); cloud(g, k * 0.095, 1.33, 0.02, P.trim, 0.006); }; pl(-1); pl(1); g.fillStyle = P.trim; g.beginPath(); g.arc(0, 1.3, 0.052, 0, 7); g.fill(); const q = g.createRadialGradient(0.01, 1.315, 0, 0, 1.3, 0.04); q.addColorStop(0, '#ffffff'); q.addColorStop(0.5, P.glow); q.addColorStop(1, dark(P.glow, 0.5)); g.fillStyle = q; g.beginPath(); g.arc(0, 1.3, 0.036, 0, 7); g.fill();
      for (const x of [-1, 1]) { scales(g, x > 0 ? 0.24 : -0.4, 1.36, x > 0 ? 0.4 : -0.24, 1.56, 0.03, P.main, lite(P.main, 0.4), dark(P.main, 0.5)); line(g, [[x * 0.4, 1.3], [x * 0.4, 1.6]], 0.016, P.trim); g.fillStyle = P.dark; g.fillRect(x > 0 ? 0.69 : -0.8, 1.2, 0.11, 0.5); line(g, [[x * 0.705, 1.3], [x * 0.705, 1.6]], 0.018, P.trim); } for (const x of [-0.12, 0.12]) { scales(g, x - 0.09, 0.5, x + 0.09, 0.86, 0.032, P.main, lite(P.main, 0.35), dark(P.main, 0.55)); line(g, [[x - 0.1, 0.5], [x + 0.1, 0.5]], 0.016, P.trim); } }
    g.fillStyle = st === 'robe' ? P.sub : P.dark; g.fillRect(-0.24, 0.985, 0.48, st === 'robe' ? 0.12 : 0.07); line(g, [[-0.24, 0.985], [0.24, 0.985]], 0.012, P.trim); const by = st === 'robe' ? 1.105 : 1.055; line(g, [[-0.24, by], [0.24, by]], 0.012, P.trim); if (st === 'robe') for (let i = -3; i < 4; i++) { g.save(); g.translate(i * 0.06, 1.045); g.rotate(0.785); g.strokeStyle = P.trim; g.lineWidth = 0.004; g.strokeRect(-0.014, -0.014, 0.028, 0.028); g.restore(); }
    // skin openings
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; if (!back) { if (f && st === 'robe') { g.beginPath(); g.moveTo(-0.075, 1.62); g.lineTo(-0.028, 1.46); g.lineTo(0.0, 1.385); g.lineTo(0.034, 1.46); g.lineTo(0.075, 1.62); g.fill(); } else if (st === 'fitted') { g.beginPath(); g.moveTo(-0.09, 1.62); g.lineTo(-0.085, 1.48); g.quadraticCurveTo(0, 1.41, 0.085, 1.48); g.lineTo(0.09, 1.62); g.fill(); for (const x of [-1, 1]) g.fillRect(x * 0.36 - 0.05, 1.2, 0.1, 0.5); } else { g.beginPath(); g.moveTo(-0.075, 1.62); g.lineTo(-0.055, 1.5); g.quadraticCurveTo(0, 1.45, 0.055, 1.5); g.lineTo(0.075, 1.62); g.fill(); } } else { g.beginPath(); g.ellipse(0, 1.6, 0.085, 0.085, 0, 0, 7); g.fill(); if (st === 'fitted') for (const x of [-1, 1]) g.fillRect(x * 0.36 - 0.05, 1.2, 0.1, 0.5); } g.fillRect(-0.09, 1.56, 0.18, 0.2); g.restore();
  }
  const d = g.getImageData(0, 0, BW, BH).data; return (u, v) => d[((Math.min(BH - 1, ((1 - v) * BH) | 0)) * BW + Math.min(BW - 1, (u * BW) | 0)) * 4 + 3] > 127;
}
const REG = { skirt: [0, 0, 512, 512], cape: [512, 0, 512, 512], sleeve: [0, 512, 256, 256], scales: [256, 512, 256, 256], feather: [512, 512, 256, 256], hair: [768, 512, 256, 256], plate: [0, 768, 256, 256], panel: [256, 768, 256, 256], ribbon: [512, 768, 256, 256], white: [900, 900, 60, 60] };
function paintGear(cv, L, P) {
  const g = cv.getContext('2d'), R = new Rand(21); g.clearRect(0, 0, 1024, 1024); const cloth = (x, y, w, h, top, bot, folds, seed) => { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, top); q.addColorStop(0.55, mix(top, bot, 0.45)); q.addColorStop(1, bot); g.fillStyle = q; g.fillRect(x, y, w, h); for (let i = 0; i < folds; i++) { const fx = x + ((i + 0.5) / folds) * w; const k = g.createLinearGradient(fx - w / folds / 2, 0, fx + w / folds / 2, 0); k.addColorStop(0, 'rgba(0,0,0,.22)'); k.addColorStop(0.4, 'rgba(255,255,255,.12)'); k.addColorStop(1, 'rgba(0,0,0,.1)'); g.fillStyle = k; g.fillRect(fx - w / folds / 2, y, w / folds, h); } void seed; };
  const hem = (x, y, w, t) => { g.fillStyle = dark(P.trim, 0.4); g.fillRect(x, y - t, w, t); g.fillStyle = P.trim; g.fillRect(x, y - t + 2, w, t * 0.16); g.fillRect(x, y - t * 0.26, w, t * 0.2); g.fillStyle = P.dark; g.fillRect(x, y - t * 0.78, w, t * 0.5); for (let i = 0; i < w / (t * 0.9); i++) { const cx = x + (i + 0.5) * t * 0.9, cy = y - t * 0.53; g.strokeStyle = P.trim; g.lineWidth = 2.2; g.beginPath(); for (let a = 0; a < 7; a += 0.4) g.lineTo(cx + Math.cos(a) * (t * 0.2 - a * 0.9), cy + Math.sin(a) * (t * 0.2 - a * 0.9)); g.stroke(); } };
  const robe = L.top === 'robe', top = robe ? P.main : P.main, bot = robe ? P.sub : P.dark; cloth(0, 0, 512, 512, top, bot, 12); if (L.skirt?.stars) { for (let i = 0; i < 170; i++) { const y = 130 + Math.pow(R.n(), 0.7) * 320, x = R.r(0, 512), r = R.r(0.8, 2.8); g.fillStyle = rgba(i % 3 ? '#ffffff' : P.trim, 0.9); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.strokeStyle = rgba(P.trim, 0.65); g.lineWidth = 1.6; for (let k = 0; k < 7; k++) { g.beginPath(); let x = R.r(0, 480), y = R.r(230, 400); for (let i = 0; i < 4; i++) { g.lineTo(x, y); x += R.r(20, 60); y += R.r(-40, 40); } g.stroke(); } } else if (L.skirt?.waves) { for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) { g.strokeStyle = rgba(j % 2 ? '#ffffff' : P.trim, 0.55); g.lineWidth = 2.4; const cx = i * 64 + (j % 2) * 32, cy = 300 + j * 38; for (let r = 10; r < 33; r += 8) { g.beginPath(); g.arc(cx, cy + 20, r, Math.PI, 0); g.stroke(); } } } else if (robe || !L.skirt?.plate) { g.save(); for (let i = 0; i < 7; i++) cloud(g, R.r(40, 470), 240 + R.r(0, 180), R.r(13, 20), rgba(P.trim, 0.75), 3); g.restore(); }
  if (L.skirt?.plate) { scales(g, 0, 10, 512, 450, 40, P.main, dark(P.main, 0.5), lite(P.main, 0.35)); } hem(0, 512, 512, 46); g.fillStyle = P.trim; g.fillRect(0, 0, 512, 10);
  if (L.skirt?.panels > 1) { const n = 1; for (let i = 0; i < n; i++) { g.fillStyle = dark(P.trim, 0.15); g.fillRect(0, 0, 14, 512); g.fillRect(498, 0, 14, 512); g.fillStyle = lite(P.trim, 0.25); g.fillRect(4, 0, 3, 512); g.fillRect(505, 0, 3, 512); } }
  cloth(512, 0, 512, 512, L.top === 'armor' ? P.sub : P.sub, mix(P.sub, P.dark, 0.75), 9); { const cx = 768, cy = 220; g.strokeStyle = P.trim; g.lineWidth = 6; for (const r of [92, 74]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); } for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; cloud(g, cx + Math.cos(a) * 46, cy + Math.sin(a) * 46, 10, P.trim, 3.4); } g.fillStyle = P.trim; g.beginPath(); g.arc(cx, cy, 13, 0, 7); g.fill(); } hem(512, 512, 512, 52); g.fillStyle = P.trim; g.fillRect(512, 0, 9, 512); g.fillRect(1015, 0, 9, 512);
  cloth(0, 512, 256, 256, P.main, mix(P.main, P.sub, 0.6), 7); hem(0, 768, 256, 34); for (let i = 0; i < 4; i++) cloud(g, 40 + i * 58, 660 + (i % 2) * 24, 9, rgba(P.trim, 0.7), 2.4);
  scales(g, 256, 512, 512, 768, 32, '#cfcfcf', '#5c5c5c', '#ffffff'); 
  g.save(); g.beginPath(); g.rect(512, 512, 256, 256); g.clip(); const fq = g.createLinearGradient(0, 512, 0, 768); fq.addColorStop(0, P.dark); fq.addColorStop(0.35, P.main); fq.addColorStop(0.75, P.sub); fq.addColorStop(1, lite(P.trim, 0.2)); g.fillStyle = fq; g.beginPath(); g.moveTo(640, 512); g.bezierCurveTo(540, 600, 530, 700, 640, 767); g.bezierCurveTo(750, 700, 740, 600, 640, 512); g.fill(); g.lineWidth = 2; for (let i = 0; i < 26; i++) { const y = 530 + i * 9; for (const k of [-1, 1]) { g.strokeStyle = i % 2 ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.28)'; g.beginPath(); g.moveTo(640, y); g.quadraticCurveTo(640 + k * 40, y + 8, 640 + k * 100, y + 40); g.stroke(); } } g.strokeStyle = P.trim; g.lineWidth = 5; g.beginPath(); g.moveTo(640, 512); g.lineTo(640, 755); g.stroke(); g.fillStyle = P.glow; g.beginPath(); g.ellipse(640, 712, 20, 28, 0, 0, 7); g.fill(); g.fillStyle = P.dark; g.beginPath(); g.ellipse(640, 712, 10, 15, 0, 0, 7); g.fill(); g.restore();
  const hq = g.createLinearGradient(0, 512, 0, 768); hq.addColorStop(0, '#ffffff'); hq.addColorStop(1, '#ffffff'); g.fillStyle = hq; g.fillRect(768, 512, 256, 256); for (let i = 0; i < 120; i++) { g.strokeStyle = i % 2 ? `rgba(0,0,0,${R.r(0.1, 0.4)})` : 'rgba(255,255,255,.5)'; g.lineWidth = R.r(1, 4); const x = 768 + R.r(0, 256); g.beginPath(); g.moveTo(x, 512); g.lineTo(x + R.r(-6, 6), 768); g.stroke(); } const aq = g.createLinearGradient(0, 512, 0, 768); aq.addColorStop(0, 'rgba(0,0,0,.35)'); aq.addColorStop(0.25, 'rgba(0,0,0,0)'); g.fillStyle = aq; g.fillRect(768, 512, 256, 256);
  const pq = g.createLinearGradient(0, 768, 0, 1024); pq.addColorStop(0, lite(P.main, 0.5)); pq.addColorStop(0.5, P.main); pq.addColorStop(1, dark(P.main, 0.45)); g.fillStyle = P.trim; g.fillRect(0, 768, 256, 256); g.fillStyle = dark(P.trim, 0.55); g.fillRect(14, 782, 228, 228); g.fillStyle = pq; g.fillRect(19, 787, 218, 218); cloud(g, 128, 900, 34, P.trim, 6);
  cloth(256, 768, 256, 256, P.sub, P.main, 3); g.strokeStyle = P.trim; g.lineWidth = 12; g.strokeRect(264, 776, 240, 240); g.lineWidth = 3; g.strokeRect(280, 792, 208, 208); cloud(g, 384, 860, 22, P.trim, 5); cloud(g, 384, 950, 18, P.trim, 4);
  cloth(512, 768, 256, 256, lite(P.sub, 0.15), P.glow, 3); g.fillStyle = P.trim; g.fillRect(512, 768, 8, 256); g.fillRect(760, 768, 8, 256); g.fillStyle = '#fff'; g.fillRect(768, 768, 256, 256);
}

/* ---------- geometry ---------- */
const geo = {
  cyl: (r0, r1, h, n = 12) => new T.CylinderGeometry(r1, r0, h, n, 1), sph: (r, a = 14, b = 10) => new T.SphereGeometry(r, a, b), box: (x, y, z) => new T.BoxGeometry(x, y, z), tor: (r, t, a = TAU, n = 28) => new T.TorusGeometry(r, t, 8, n, a), cone: (r, h, n = 10) => new T.ConeGeometry(r, h, n), dome: (r, k = 0.5) => new T.SphereGeometry(r, 18, 10, 0, TAU, 0, Math.PI * k), cry: (r, h, n = 5) => { const g = new T.ConeGeometry(r, h, n).toNonIndexed(); g.computeVertexNormals(); return g; },
  tube: (pts, r, n = 16, rad = 8, taper) => { const c = new T.CatmullRomCurve3(pts.map((p) => V(...p))), g = new T.TubeGeometry(c, n, r, rad, false); if (taper) { const p = g.attributes.position, q = V(0, 0, 0); for (let i = 0; i <= n; i++) { c.getPointAt(i / n, q); const k = taper(i / n); for (let j = 0; j <= rad; j++) { const x = i * (rad + 1) + j; p.setXYZ(x, q.x + (p.getX(x) - q.x) * k, q.y + (p.getY(x) - q.y) * k, q.z + (p.getZ(x) - q.z) * k); } } g.computeVertexNormals(); } return g; },
  blade: (pts, t = 0.012, bev = 0.02) => { const s = new T.Shape(); pts.forEach((p, i) => (i ? (p.length === 6 ? s.bezierCurveTo(...p) : p.length === 4 ? s.quadraticCurveTo(...p) : s.lineTo(...p)) : s.moveTo(...p))); const g = new T.ExtrudeGeometry(s, { depth: t * 0.2, bevelEnabled: true, bevelThickness: t, bevelSize: bev, bevelOffset: -bev, bevelSegments: 1, curveSegments: 10 }); g.translate(0, 0, -t * 0.1); return g; },
};
const GEO = geo;
const TR = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s)); 
const METAL = [0.85, 0.3, 0], CLOTH = [0, 0.78, 0], GLOW = [0, 0.3, 2.2], WOOD = [0.1, 0.6, 0], HAIR = [0.05, 0.42, 0], STEEL = [0.9, 0.22, 0];
class Gear {
  constructor(s, L, P) { this.s = s; this.L = L; this.P = P; this.list = []; this.n = s.names.length; }
  /** w: bone name | [[bone,weight]..] | (x,y,z,u,v)=>pairs ; region maps uv into the gear atlas */
  add(g, m, w, { col = '#ffffff', col2, pbr = CLOTH, reg = 'white', sway = 0 } = {}) {
    g = g.clone(); const uv0 = g.attributes.uv, p = g.attributes.position, n = p.count, R = REG[reg], uv = new Float32Array(n * 2), c = new Float32Array(n * 3), b = new Float32Array(n * 3), sw = new Float32Array(n), si = new Uint16Array(n * 4), wt = new Float32Array(n * 4), A_ = C(col), B_ = C(col2 || col), t = new T.Color(); const raw = uv0 ? Array.from(uv0.array) : new Array(n * 2).fill(0.5); if (m) g.applyMatrix4(m); if (!g.attributes.normal) g.computeVertexNormals();
    for (let i = 0; i < n; i++) { const u = raw[i * 2], v = raw[i * 2 + 1], fu = reg === 'white' ? 0.5 : T.MathUtils.clamp(u, 0.004, 0.996), fv = reg === 'white' ? 0.5 : T.MathUtils.clamp(v, 0.004, 0.996); uv[i * 2] = (R[0] + fu * R[2]) / 1024; uv[i * 2 + 1] = 1 - (R[1] + (1 - fv) * R[3]) / 1024; t.copy(A_).lerp(B_, col2 ? 1 - v : 0); c.set([t.r, t.g, t.b], i * 3); b.set(pbr, i * 3); sw[i] = typeof sway === 'function' ? sway(u, v) : sway; const W = typeof w === 'function' ? w(p.getX(i), p.getY(i), p.getZ(i), u, v) : typeof w === 'string' ? [[w, 1]] : w; let s = 0; W.slice(0, 4).forEach(([k, q], j) => { si[i * 4 + j] = typeof k === 'number' ? this.n + k : this.s.idx[k]; wt[i * 4 + j] = q; s += q; }); for (let j = 0; j < 4; j++) wt[i * 4 + j] /= s || 1; }
    const o = new T.BufferGeometry(); o.setAttribute('position', p); o.setAttribute('normal', g.attributes.normal); o.setAttribute('uv', new T.BufferAttribute(uv, 2)); o.setAttribute('color', new T.BufferAttribute(c, 3)); o.setAttribute('pbrv', new T.BufferAttribute(b, 3)); o.setAttribute('sway', new T.BufferAttribute(sw, 1)); o.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); o.setAttribute('skinWeight', new T.BufferAttribute(wt, 4)); if (g.index) o.setIndex(g.index); else o.setIndex([...Array(n).keys()]); this.list.push(o); return this;
  }
  addHair(g, P) { if (!g) return; const n = g.attributes.position.count, p = g.attributes.position, uv = new Float32Array(n * 2), c = new Float32Array(n * 3), b = new Float32Array(n * 3), a = C(P.hair), d = C(P.hair2), t = new T.Color(), R = REG.hair; for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = Math.atan2(x, z + 0.02) / TAU + 0.5; uv[i * 2] = (R[0] + 4 + ((q * 3) % 1) * 248) / 1024; uv[i * 2 + 1] = 1 - (R[1] + 70 + T.MathUtils.clamp((1.85 - y) / 0.7, 0, 1) * 180) / 1024; t.copy(a).lerp(d, smooth(1.62, 1.25, y) * 0.9); c.set([t.r * 1.25, t.g * 1.25, t.b * 1.25], i * 3); b.set(HAIR, i * 3); } const o = new T.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) o.setAttribute(k, g.attributes[k]); o.setAttribute('uv', new T.BufferAttribute(uv, 2)); o.setAttribute('color', new T.BufferAttribute(c, 3)); o.setAttribute('pbrv', new T.BufferAttribute(b, 3)); o.setAttribute('sway', new T.BufferAttribute(new Float32Array(n), 1)); o.setIndex(g.index); this.list.push(o); }
  /** matrix taking weapon space (+Y along the grip, +X edge/aim) to model rest space */
  grip(hand = 'r', off = 0) { const m = this.s.rest[this.s.idx['hand_' + hand]], X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0); m.extractBasis(X, Y, Z); X.normalize(); Y.normalize(); Z.normalize(); const o = V(0, 0, 0).setFromMatrixPosition(m).addScaledVector(Y, 0.085).addScaledVector(X, 0.032).addScaledVector(Z, off); return new T.Matrix4().makeBasis(Y, Z, X).setPosition(o); }
  build() { const g = U.mergeGeometries(this.list, false); this.list = []; return g; }
}
function grid(nu, nv, f) { const g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, u = g.attributes.uv, o = [0, 0, 0]; for (let i = 0; i < p.count; i++) { f(u.getX(i), 1 - u.getY(i), o); p.setXYZ(i, ...o); } g.computeVertexNormals(); return g; }
const legW = (x, y) => { const r = smooth(0.07, -0.07, x), d = smooth(1.0, 0.72, y) * 0.82, k = smooth(0.56, 0.36, y) * 0.55; return [['pelvis', 1 - d], [r > 0.5 ? 'thigh_r' : 'thigh_l', d * (1 - k) * Math.max(r, 1 - r)], [r > 0.5 ? 'thigh_l' : 'thigh_r', d * Math.min(r, 1 - r)], [r > 0.5 ? 'calf_r' : 'calf_l', d * k * Math.max(r, 1 - r)]]; };
function skirt(G, S, f) { const n = S.panels || 1, rx = f ? 0.158 : 0.175, rz = f ? 0.122 : 0.135; for (let i = 0; i < n; i++) { const gap = n > 1 ? 0.04 : 0, a0 = (i / n) * TAU + (n > 1 ? gap : 0) + (n % 2 ? Math.PI / n : 0), w = TAU / n - gap * 2 + (n > 1 && !S.slit ? 0.22 : 0); const back = Math.cos(a0 + w / 2); G.add(grid(n > 1 ? 12 : 48, 12, (u, v, o) => { const a = a0 + u * w + Math.PI * 0, r = Math.pow(v, 0.8), fold = Math.sin(a * 11) * 0.016 * v + Math.sin(a * 5 + i) * 0.012 * v, q = lerp(0, S.r - rx, r) + fold + (i % 2) * 0.012; o[0] = Math.sin(a) * (rx + q); o[1] = 1.035 - v * S.len + (n > 1 ? Math.cos((u - 0.5) * 3) * -0.05 * v * (S.plate ? 1 : 0.6) : 0); o[2] = Math.cos(a) * (rz + q) - 0.015 - (back < -0.5 ? v * 0.02 : 0); }), null, legW, { reg: 'skirt', pbr: S.plate ? [0.55, 0.42, 0] : CLOTH, sway: (u, v) => (1 - v) * (S.plate ? 0.35 : 0.85) }); } }
function cape(G, c) { const draw = (x0, x1) => G.add(grid(16, 16, (u, v, o) => { const x = lerp(x0, x1, u), a = x * 1.5, w = lerp(0.2, c.w * 0.5, Math.pow(v, 0.7)); o[0] = Math.sin(a) * w; o[1] = 1.49 - v * c.len - Math.cos(a) * 0.02; o[2] = -0.135 - v * 0.17 - Math.cos(a * 1.2) * 0.04 * (1 + v) + Math.sin(u * 22) * 0.013 * v + (1 - Math.cos(a)) * 0.09; }), null, (x, y) => { const t = smooth(1.42, 0.8, y); return [['spine_03', 1 - t * 0.75], ['pelvis', t * 0.75]]; }, { reg: 'cape', sway: (u, v) => (1 - v) * 1.05 }); if (c.split) { draw(-1, -0.15); draw(0.15, 1); } else draw(-1, 1);
  if (c.fur) { const R = new Rand(3); for (let i = 0; i < 90; i++) { const a = lerp(-2.6, 2.6, i / 89) + Math.PI, x = Math.sin(a) * 0.2, z = Math.cos(a) * 0.15 - 0.04, y = 1.485 + R.r(-0.02, 0.025); G.add(geo.cone(0.026, R.r(0.1, 0.15), 5), TR(x, y, z, Math.cos(a) * 1.25 + R.r(-0.3, 0.3), 0, -Math.sin(a) * 1.25 + R.r(-0.3, 0.3)), 'spine_03', { col: lite(G.P.sub, 0.55), col2: '#ffffff', pbr: [0, 0.95, 0] }); } } }
function sleeves(G, r) { for (const sd of [1, -1]) { const k = sd > 0 ? 'l' : 'r'; G.add(grid(20, 8, (u, v, o) => { const a = u * TAU, q = lerp(0.056, r, Math.pow(v, 1.4)); o[0] = sd * lerp(0.4, 0.74, v) + (Math.cos(a) < 0 ? -sd * 0.02 * v : 0); o[1] = 1.455 - (q - 0.056) * 0.72 + Math.cos(a) * q * (1 + v * 0.25); o[2] = -0.068 + Math.sin(a) * q * (1 - v * 0.45) + Math.sin(a * 6) * 0.006 * v; }), null, (x) => { const t = smooth(0.42, 0.52, Math.abs(x)); return [['upperarm_' + k, 1 - t], ['lowerarm_' + k, t]]; }, { reg: 'sleeve', sway: (u, v) => (1 - v) * 0.6 }); } }
function lock(G, pts, w, col, col2, sw = 0.9, reg = 'hair') { const g = geo.tube(pts, w, 14, 7, (t) => Math.sin(Math.min(1, t * 5 + 0.35) * 1.5708) * Math.pow(1 - t, 0.55) + 0.02), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), 1 - u.getX(i)); const p = g.attributes.position; void p; G.add(g, null, (x, y) => { const t = smooth(1.6, 1.15, y) * 0.8; return [['Head', 1 - t], ['spine_03', t]]; }, { col, col2, pbr: HAIR, reg, sway: (a, v) => (1 - v) * sw }); }
function tail(G, t, P) { const R = new Rand(9), y = 1.64 + t.y, z0 = -0.1; if (!t.low) { G.add(geo.cyl(0.035, 0.028, 0.05, 12), TR(0, y + 0.02, z0 - 0.02, -0.9), 'Head', { col: P.trim, pbr: METAL }); } for (let i = 0; i < t.n; i++) { const k = t.n > 1 ? i / (t.n - 1) - 0.5 : 0, l = t.len * R.r(0.85, 1.08), x = k * (t.low ? 0.17 : 0.06); lock(G, [[x * 0.5, y, z0 + 0.02], [x, y + (t.low ? -0.06 : 0.05), z0 - 0.08], [x * 1.4, y - l * 0.35, z0 - (t.low ? 0.09 : 0.17)], [x * 1.9 + R.r(-0.03, 0.03), y - l * 0.7, z0 - 0.15], [x * 2.1 + R.r(-0.05, 0.05), y - l, z0 - R.r(0.1, 0.19)]], R.r(0.032, 0.046), P.hair, P.hair2); } if (t.low) for (const sd of [1, -1]) lock(G, [[sd * 0.075, 1.74, 0.05], [sd * 0.1, 1.66, 0.06], [sd * 0.1, 1.54, 0.075], [sd * 0.12, 1.42, 0.12], [sd * 0.11, 1.26, 0.14]], 0.016, P.hair, P.hair2, 0.5); }
const SH = 0.205, SY = 1.475;
function pauldrons(G, kind, P) { for (const sd of [1, -1]) { const k = sd > 0 ? 'l' : 'r', w = [['clavicle_' + k, 0.45], ['upperarm_' + k, 0.55]], at = (x, y, z, ...r) => TR(sd * x, y, z, ...r), pl = (r, x, y, tilt, o = {}) => { G.add(geo.dome(r, 0.5), TR(sd * x, y, -0.06, 0, 0, -sd * tilt, [1, 0.72, 1.12]), w, { reg: 'plate', pbr: METAL, ...o }); G.add(geo.tor(r, 0.009), new T.Matrix4().multiplyMatrices(TR(sd * x, y, -0.06, 0, 0, -sd * tilt, [1, 0.72, 1.12]), TR(0, 0, 0, Math.PI / 2)), w, { col: P.trim, pbr: METAL }); };
    if (kind === 'heavy') { pl(0.16, 0.24, 1.46, 0.75); pl(0.135, 0.3, 1.43, 1.05); pl(0.11, 0.36, 1.41, 1.25); for (let i = 0; i < 3; i++) G.add(geo.cone(0.026, 0.13, 8), TR(sd * (0.25 + i * 0.05), 1.59 - i * 0.025, -0.06 + (i - 1) * 0.06, 0, 0, -sd * 0.5), w, { col: P.trim, pbr: METAL }); }
    if (kind === 'dragon') { pl(0.135, 0.235, 1.455, 0.75); pl(0.11, 0.3, 1.425, 1.1); pl(0.09, 0.355, 1.415, 1.3); G.add(geo.sph(0.062), TR(sd * 0.27, 1.555, -0.03, 0.2, 0, 0, [0.9, 0.75, 1.2]), w, { col: P.trim, pbr: METAL }); G.add(geo.box(0.07, 0.035, 0.1), TR(sd * 0.275, 1.545, 0.055, 0.15), w, { col: P.trim, pbr: METAL }); for (const q of [1, -1]) { G.add(geo.tube([[0, 0, 0], [q * 0.02, 0.05, -0.05], [q * 0.035, 0.07, -0.12], [q * 0.03, 0.12, -0.16]], 0.011, 10, 6, (t) => 1 - t * 0.85), TR(sd * 0.27, 1.59, -0.03), w, { col: lite(P.trim, 0.4), pbr: METAL }); G.add(geo.sph(0.011, 8, 6), TR(sd * 0.27 + q * 0.035, 1.575, 0.03), w, { col: P.glow, pbr: GLOW }); } }
    if (kind === 'leaf') for (let i = 0; i < 4; i++) G.add(geo.blade([[0, 0], [0.07, 0.07, 0.05, 0.17], [0.0, 0.2, 0, 0.23], [-0.05, 0.12, -0.06, 0.08], [0, 0]], 0.006, 0.008), new T.Matrix4().multiplyMatrices(TR(sd * 0.175, 1.515 - i * 0.004, -0.06 + (i - 1.5) * 0.05, (i - 1.5) * 0.25, 0, -sd * (1.45 + (i % 2) * 0.1)), TR(0, 0, 0, 0, Math.PI / 2)), w, { col: i % 2 ? P.sub : P.trim, pbr: METAL });
    if (kind === 'blade') { pl(0.1, 0.23, 1.46, 0.85); for (let i = 0; i < 3; i++) G.add(geo.blade([[0, 0], [0.05, 0.1, 0.02, 0.24 - i * 0.04], [-0.035, 0.12, -0.035, 0]], 0.008, 0.01), TR(sd * (0.23 + i * 0.035), 1.5 - i * 0.02, -0.06, 0, 0, -sd * (0.75 + i * 0.3)), w, { col: i ? P.trim : P.main, pbr: METAL }); }
    if (kind === 'feather') for (let i = 0; i < 7; i++) G.add(grid(3, 6, (u, v, o) => { o[0] = (u - 0.5) * 0.13 * Math.sin(Math.min(1, v * 1.2 + 0.2) * 2.6); o[1] = v * (0.3 - Math.abs(i - 3) * 0.03); o[2] = -v * v * 0.07 + Math.abs(u - 0.5) * 0.03; }), TR(sd * 0.17, 1.5, -0.1 + (i - 3) * 0.028, (i - 3) * -0.22, 0, -sd * (0.75 + Math.abs(i - 3) * 0.12)), w, { reg: 'feather', pbr: [0.1, 0.5, 0.15], sway: (u, v) => (1 - v) * 0.3 });
    if (kind === 'ice') { pl(0.135, 0.235, 1.455, 0.8, { col: lite(P.sub, 0.3) }); const R = new Rand(sd + 5); for (let i = 0; i < 7; i++) G.add(geo.cry(R.r(0.018, 0.034), R.r(0.14, 0.3)), TR(sd * R.r(0.2, 0.32), 1.58 - i * 0.01, -0.06 + R.r(-0.09, 0.09), R.r(-0.4, 0.4), 0, -sd * R.r(0.25, 0.95)), w, { col: lite(P.glow, 0.25), pbr: [0.1, 0.12, 0.55] }); } void at; } }
function crown(G, kind, P) { const H = 'Head', add = (g, m, o) => G.add(g, m, H, o), gold = { col: P.trim, pbr: METAL }, glow = { col: P.glow, pbr: GLOW };
  if (kind === 'guan') { add(geo.cyl(0.05, 0.036, 0.075, 8), TR(0, 1.845, -0.05, -0.2), gold); add(geo.blade([[-0.03, 0], [0.03, 0], [0.035, 0.035, 0.0, 0.075], [-0.035, 0.035, -0.03, 0]], 0.005, 0.005), TR(0, 1.87, -0.02, -0.15), gold); add(geo.cyl(0.006, 0.006, 0.2, 6), TR(0, 1.86, -0.05, 0, 0, Math.PI / 2), gold); add(geo.sph(0.014), TR(0, 1.86, -0.005), glow); add(geo.tor(0.098, 0.007, Math.PI), TR(0, 1.745, 0.012, Math.PI / 2 - 0.1, 0, 0, [0.86, 1.1, 1]), gold); }
  if (kind === 'moon') { add(geo.blade([[0.0, -0.05], [0.07, -0.03, 0.06, 0.06], [0.04, -0.005, 0, -0.01], [-0.04, -0.005, -0.06, 0.06], [-0.07, -0.03, 0, -0.05]], 0.005, 0.005), TR(0, 1.8, 0.085, -0.25), { col: P.trim, pbr: [0.6, 0.2, 0.5] }); for (const x of [-1, 1]) add(geo.tube([[x * 0.085, 1.76, 0.0], [x * 0.12, 1.83, -0.05], [x * 0.13, 1.92, -0.1]], 0.008, 8, 6, (t) => 1.2 - t), null, gold); }
  if (kind === 'star') { add(geo.tor(0.1, 0.006, Math.PI), TR(0, 1.77, -0.005, -0.5, 0, 0, [0.9, 0.9, 1]), gold); }
  if (kind === 'band') { add(geo.tor(0.1, 0.012, TAU), TR(0, 1.755, -0.005, Math.PI / 2 - 0.12, 0, 0, [0.82, 1.06, 1]), { col: P.sub, pbr: CLOTH }); add(geo.sph(0.018), TR(0, 1.765, 0.102, 0, 0, 0, [1, 1, 0.5]), glow); for (const x of [-1, 1]) G.add(grid(2, 8, (u, v, o) => { o[0] = x * 0.02 + (u - 0.5) * 0.03 + x * v * 0.06; o[1] = 1.74 - v * 0.42; o[2] = -0.11 - v * 0.1; }), null, (a, y) => [['Head', smooth(1.35, 1.6, y) + 0.1], ['spine_03', smooth(1.65, 1.4, y)]], { col: P.sub, sway: (u, v) => 1 - v }); }
  if (kind === 'horn') { add(geo.tor(0.104, 0.016, TAU), TR(0, 1.765, -0.005, Math.PI / 2 - 0.1, 0, 0, [0.86, 1.04, 1]), gold); for (const x of [-1, 1]) add(geo.tube([[x * 0.085, 1.78, 0.01], [x * 0.17, 1.81, 0.0], [x * 0.205, 1.89, 0.015], [x * 0.17, 1.98, 0.04]], 0.026, 14, 8, (t) => 1 - t * 0.9), null, { col: lite(P.trim, 0.45), col2: P.dark, pbr: [0.2, 0.45, 0] }); add(geo.sph(0.02), TR(0, 1.78, 0.1), glow); }
  if (kind === 'lotus') for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; add(geo.blade([[0, 0], [0.03, 0.03, 0, 0.09], [-0.03, 0.03, 0, 0]], 0.004, 0.004), new T.Matrix4().multiplyMatrices(TR(0, 1.835, -0.045, -0.35), TR(0, 0, 0, 0, a, 0).multiply(TR(0, 0, 0.018, 0.75))), { col: i % 2 ? '#ffc9de' : '#fff2f7', pbr: [0.1, 0.35, 0.35] }); }
  if (kind === 'phoenix') { for (let i = 0; i < 7; i++) { const k = i - 3; add(grid(2, 6, (u, v, o) => { o[0] = (u - 0.5) * 0.06 * Math.sin(v * 2.4 + 0.4); o[1] = v * (0.24 - Math.abs(k) * 0.03); o[2] = -v * v * 0.1; }), TR(k * 0.014, 1.83, -0.03, -0.25, 0, -k * 0.28), { reg: 'feather', pbr: [0.3, 0.35, 0.35] }); } add(geo.tor(0.1, 0.008, Math.PI), TR(0, 1.765, 0, -0.45, 0, 0, [0.88, 0.95, 1]), gold); add(geo.cone(0.016, 0.07, 6), TR(0, 1.82, 0.085, 0.9), gold); add(geo.sph(0.013), TR(0, 1.8, 0.1), glow); }
  if (kind === 'wing') for (const x of [-1, 1]) { for (let i = 0; i < 4; i++) add(geo.blade([[0, 0], [0.03, 0.06, 0.0, 0.17 - i * 0.025], [-0.025, 0.06, -0.015, 0]], 0.004, 0.005), TR(x * 0.088, 1.75 - i * 0.012, 0.01 - i * 0.02, -0.75 - i * 0.28, x * 0.3, -x * 0.25), { col: i % 2 ? P.sub : P.trim, pbr: METAL }); add(geo.sph(0.017), TR(x * 0.092, 1.745, 0.02), glow); }
  if (kind === 'helmet') { add(geo.dome(0.118, 0.62), TR(0, 1.735, -0.005, -0.12, 0, 0, [0.95, 1.12, 1.1]), { reg: 'plate', pbr: METAL }); add(geo.tor(0.114, 0.014), TR(0, 1.715, -0.003, Math.PI / 2 - 0.12, 0, 0, [0.95, 1.1, 1]), gold); add(geo.cyl(0.1, 0.135, 0.12, 14), TR(0, 1.63, -0.03), { reg: 'scales', col: P.main, pbr: METAL }); add(geo.cone(0.02, 0.1, 8), TR(0, 1.89, -0.02), gold); lock(G, [[0, 1.93, -0.02], [0, 1.99, -0.07], [0, 1.94, -0.17], [0, 1.8, -0.24]], 0.03, P.glow, P.sub, 0.5); add(geo.box(0.12, 0.035, 0.05), TR(0, 1.69, 0.095), { col: P.dark, pbr: METAL }); for (const x of [-1, 1]) add(geo.box(0.034, 0.012, 0.012), TR(x * 0.032, 1.69, 0.122), glow); add(geo.blade([[-0.05, 0.02], [0.05, 0.02], [0.03, -0.09], [-0.03, -0.09]], 0.02, 0.004), TR(0, 1.65, 0.095), { col: P.trim, pbr: METAL }); }
  if (kind === 'hat') { add(geo.cone(0.21, 0.15, 14), TR(0, 1.79, -0.01, -0.06), { reg: 'cape', pbr: CLOTH }); add(geo.tor(0.205, 0.012), TR(0, 1.717, -0.005, Math.PI / 2 - 0.06), gold); add(geo.sph(0.03), TR(0, 1.875, -0.015), glow); add(geo.sph(0.1), TR(0, 1.665, 0.002, 0, 0, 0, [0.85, 1.05, 1]), { col: P.dark, pbr: CLOTH }); for (const x of [-1, 1]) add(geo.sph(0.016, 8, 6), TR(x * 0.036, 1.675, 0.092), glow); }
  if (kind === 'ice') { for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.36, h = 0.2 - Math.abs(i - 4) * 0.028; add(geo.cry(0.019, h), TR(Math.sin(a) * 0.092, 1.79 + h * 0.42, Math.cos(a) * 0.1 - 0.01, 0.12 * Math.cos(a), 0, -0.2 * Math.sin(a)), { col: lite(P.glow, 0.3), pbr: [0.1, 0.1, 0.7] }); } add(geo.tor(0.1, 0.01, TAU), TR(0, 1.775, -0.005, Math.PI / 2 - 0.1, 0, 0, [0.88, 1.05, 1]), { col: P.trim, pbr: METAL }); } }

/** weapon builders: add(geometry, weaponSpaceMatrix, options) */
const WEAPONS = {
  spear(w, P) { w(geo.cyl(0.015, 0.015, 1.95, 10), TR(0, 0.22, 0), { col: P.dark, pbr: [0.5, 0.35, 0] }); for (const y of [-0.74, -0.2, 0.2, 0.75, 1.12]) w(geo.cyl(0.022, 0.022, 0.05, 10), TR(0, y, 0), { col: P.trim, pbr: METAL }); w(geo.cone(0.02, 0.12, 8), TR(0, -0.81, 0, Math.PI), { col: P.trim, pbr: METAL }); w(geo.blade([[-0.02, 0], [0.1, 0.02, 0.15, 0.2], [0.17, 0.42, 0.02, 0.62], [0.05, 0.42, -0.015, 0.34], [-0.05, 0.3, -0.07, 0.31], [-0.02, 0.2, -0.02, 0]], 0.012, 0.025), TR(0, 1.2, 0), { col: '#e8f4f8', pbr: STEEL }); w(geo.blade([[0.04, 0.06], [0.12, 0.1, 0.13, 0.22], [0.14, 0.4, 0.05, 0.52], [0.09, 0.36, 0.085, 0.22], [0.08, 0.12, 0.04, 0.06]], 0.015, 0.006), TR(0, 1.2, 0), { col: P.glow, pbr: [0, 0.3, 1.5] }); w(geo.sph(0.05), TR(0, 1.18, 0, 0, 0, 0, [1.1, 1.2, 0.8]), { col: P.trim, pbr: METAL }); for (const z of [-1, 1]) w(geo.tube([[0, 1.18, z * 0.02], [-0.06, 1.24, z * 0.04], [-0.1, 1.2, z * 0.05], [-0.14, 1.26, z * 0.05]], 0.01, 8, 6, (t) => 1 - t * 0.8), null, { col: P.trim, pbr: METAL }); w(geo.cone(0.045, 0.2, 10), TR(0, 1.04, 0, 0), { col: '#c02a22', pbr: CLOTH }); },
  pike(w, P, l) { w(geo.cyl(0.018, 0.018, 1.6, 6), TR(0, 0.2, 0), { col: P.dark, pbr: WOOD }); w(geo.blade([[-0.05, 0], [0.05, 0], [0.07, 0.12, 0, 0.36], [-0.07, 0.12, -0.05, 0]], 0.014, 0.015), TR(0, 1.0, 0), { col: '#e6eef2', pbr: STEEL }); w(geo.cone(0.05, 0.14, 8), TR(0, 0.93, 0), { col: P.glow, pbr: CLOTH }); l(geo.cyl(0.27, 0.29, 0.05, 8), TR(0.06, 0, 0.1, Math.PI / 2), { reg: 'plate', pbr: METAL }); l(geo.tor(0.285, 0.026, TAU, 16), TR(0.06, 0, 0.1), { col: P.trim, pbr: METAL }); l(geo.sph(0.08, 10, 8), TR(0.06, 0, 0.13, 0, 0, 0, [1, 1, 0.6]), { col: P.glow, pbr: [0, 0.3, 1.1] }); },
  lantern(w, P) { w(geo.cyl(0.014, 0.018, 1.4, 6), TR(0, 0.12, 0), { col: P.dark, pbr: WOOD }); w(geo.tor(0.1, 0.012, TAU, 14), TR(0, 0.92, 0), { col: P.trim, pbr: METAL }); w(new T.OctahedronGeometry(0.07), TR(0, 0.92, 0, 0, 0, 0, [1, 1.4, 1]), { col: P.glow, pbr: [0, 0.2, 1.8] }); },
  daggers(w, P, l) { for (const a of [w, l]) { a(geo.cyl(0.013, 0.015, 0.15, 8), TR(), { col: P.dark, pbr: WOOD }); a(geo.tor(0.03, 0.007), TR(0, -0.1, 0), { col: P.trim, pbr: METAL }); a(geo.blade([[-0.05, 0], [0.06, 0], [0.02, 0.03], [-0.05, 0.02]], 0.014, 0.004), TR(0, 0.075, 0), { col: P.trim, pbr: METAL }); a(geo.blade([[-0.022, 0], [0.028, 0], [0.075, 0.2, 0.04, 0.36], [0.02, 0.45, -0.06, 0.53], [-0.01, 0.4, -0.005, 0.3], [0.0, 0.15, -0.022, 0]], 0.009, 0.016), TR(0, 0.09, 0), { col: '#eef0ff', pbr: STEEL }); a(geo.blade([[0.03, 0.06], [0.06, 0.2, 0.035, 0.35], [0.015, 0.43, -0.035, 0.5], [0.0, 0.4, 0.012, 0.3], [0.03, 0.18, 0.03, 0.06]], 0.011, 0.004), TR(0, 0.09, 0), { col: P.glow, pbr: [0, 0.3, 1.6] }); } },
  starstaff(w, P) { w(geo.cyl(0.013, 0.016, 1.5, 10), TR(0, 0.1, 0), { col: P.dark, pbr: [0.6, 0.35, 0] }); for (const y of [-0.62, 0, 0.5, 0.82]) w(geo.sph(0.024), TR(0, y, 0), { col: P.trim, pbr: METAL }); w(geo.tor(0.15, 0.011), TR(0, 1.02, 0), { col: P.trim, pbr: METAL }); w(geo.tor(0.11, 0.006), TR(0, 1.02, 0, 0, 0.9), { col: P.trim, pbr: METAL }); w(new T.OctahedronGeometry(0.062), TR(0, 1.02, 0, 0, 0, 0, [1, 1.5, 1]), { col: P.glow, pbr: [0, 0.1, 2] }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; w(geo.cry(0.012, i % 2 ? 0.05 : 0.1, 4), TR(Math.cos(a) * 0.185, 1.02 + Math.sin(a) * 0.185, 0, 0, 0, a - Math.PI / 2), { col: P.trim, pbr: METAL }); } },
  bow(w, P, l) { const limb = (q) => [[0.05, 0, 0], [0.085, q * 0.16, 0], [0.03, q * 0.42, 0], [-0.09, q * 0.62, 0], [-0.08, q * 0.74, 0], [-0.02, q * 0.79, 0]]; for (const q of [1, -1]) { l(geo.tube(limb(q), 0.021, 22, 8, (t) => 1.25 - t * 0.9), null, { col: P.trim, pbr: METAL }); l(geo.tube(limb(q).map(([x, y]) => [x + 0.016, y, 0]), 0.009, 22, 6, (t) => 1.2 - t), null, { col: P.glow, pbr: [0, 0.3, 1.4] }); for (let i = 0; i < 3; i++) l(geo.blade([[0, 0], [0.05, 0.05, 0.015, 0.15], [-0.02, 0.06, -0.01, 0]], 0.004, 0.005), TR(0.07 - i * 0.02, q * (0.12 + i * 0.13), 0, 0, 0, q > 0 ? -0.5 : Math.PI + 0.5), { col: i % 2 ? P.sub : P.trim, pbr: METAL }); l(geo.cyl(0.0035, 0.0035, 0.7, 5), TR(-0.1, q * 0.31, 0, 0, 0, q * 0.06), { col: P.glow, pbr: GLOW }); } l(geo.cyl(0.02, 0.02, 0.15, 10), TR(0.045, 0, 0), { col: P.dark, pbr: WOOD }); l(new T.OctahedronGeometry(0.03), TR(0.09, 0.0, 0), { col: P.glow, pbr: GLOW }); },
  hammer(w, P) { w(geo.cyl(0.021, 0.024, 1.35, 10), TR(0, 0.2, 0), { col: P.dark, pbr: WOOD }); for (const y of [-0.46, -0.1, 0.5]) w(geo.cyl(0.03, 0.03, 0.05, 10), TR(0, y, 0), { col: P.trim, pbr: METAL }); w(geo.sph(0.04), TR(0, -0.5, 0), { col: P.trim, pbr: METAL }); w(geo.cyl(0.13, 0.13, 0.34, 8), TR(0, 0.88, 0, 0, 0, Math.PI / 2), { reg: 'plate', pbr: METAL }); for (const x of [-1, 1]) { w(geo.cyl(x > 0 ? 0.15 : 0.175, x > 0 ? 0.175 : 0.15, 0.07, 8), TR(x * 0.2, 0.88, 0, 0, 0, Math.PI / 2), { col: P.trim, pbr: METAL }); w(geo.cyl(0.12, 0.12, 0.03, 8), TR(x * 0.245, 0.88, 0, 0, 0, Math.PI / 2), { col: P.glow, pbr: [0, 0.3, 0.9] }); } w(geo.tor(0.137, 0.012), TR(0, 0.88, 0, 0, Math.PI / 2), { col: P.glow, pbr: GLOW }); w(geo.cone(0.05, 0.16, 8), TR(0, 1.07, 0), { col: P.trim, pbr: METAL }); },
  lotus(w, P) { w(geo.cyl(0.012, 0.016, 1.4, 10), TR(0, 0.08, 0), { col: P.trim, pbr: METAL }); w(geo.tube([[0.03, 0.2, 0], [0, 0.35, 0.03], [-0.03, 0.5, 0], [0, 0.65, -0.03], [0.03, 0.8, 0]], 0.009, 24, 6), null, { col: P.sub, pbr: [0.3, 0.3, 0.2] }); for (let j = 0; j < 3; j++) for (let i = 0; i < 8 - j; i++) { const a = (i / (8 - j)) * TAU + j * 0.4, t = 1.0 - j * 0.36, m = TR(0, 0.8 + j * 0.02, 0, 0, a, 0).multiply(TR(0, 0, 0.03, t)); w(grid(4, 6, (u, v, o) => { const q = Math.sin(Math.pow(v, 0.8) * Math.PI) * 0.055 + 0.004; o[0] = (u - 0.5) * 2 * q; o[1] = v * 0.21; o[2] = -Math.pow(v, 2) * 0.05 + Math.pow((u - 0.5) * 2, 2) * 0.025; }), m, { col: '#fff4f8', col2: '#ff9cc4', pbr: [0, 0.4, 0.45] }); } w(geo.sph(0.045), TR(0, 0.9, 0), { col: P.glow, pbr: GLOW }); },
  fan(w, P) { w(geo.cyl(0.012, 0.016, 0.16, 8), TR(0, -0.02, 0), { col: P.dark, pbr: WOOD }); for (let i = 0; i < 11; i++) { const a = (i - 5) * 0.235; w(grid(2, 6, (u, v, o) => { o[0] = (u - 0.5) * 0.14 * Math.sin(v * 2 + 0.5); o[1] = v * 0.5; o[2] = (u - 0.5) * 0.02 + Math.sin(i) * 0.004; }), TR(0, 0.05, (i % 2) * 0.008, 0, 0, -a), { reg: 'feather', pbr: [0.15, 0.45, 0.4] }); w(geo.cyl(0.004, 0.006, 0.34, 6), TR(Math.sin(a) * 0.2, 0.05 + Math.cos(a) * 0.2, 0.012, 0, 0, -a), { col: P.trim, pbr: METAL }); } w(geo.sph(0.026), TR(0, 0.06, 0), { col: P.glow, pbr: GLOW }); },
  sword(w, P, k = 1) { w(geo.cyl(0.013, 0.013, 0.17, 8), TR(), { col: P.dark, pbr: WOOD }); w(geo.sph(0.02), TR(0, -0.1, 0), { col: P.trim, pbr: METAL }); w(geo.blade([[-0.075, 0.02], [0, 0.0], [0.075, 0.02], [0.05, 0.045], [-0.05, 0.045]], 0.016, 0.005), TR(0, 0.08, 0), { col: P.trim, pbr: METAL }); w(geo.blade([[-0.024, 0], [0.024, 0], [0.019, 0.8], [0, 0.9], [-0.019, 0.8]], 0.008, 0.017), TR(0, 0.11, 0, 0, 0, 0, k), { col: '#f2f9ff', pbr: STEEL }); w(geo.box(0.007, 0.72, 0.019), TR(0, 0.5, 0), { col: P.glow, pbr: [0, 0.3, 1.8] }); },
  jian(w, P) { WEAPONS.sword(w, P); w(geo.cone(0.018, 0.16, 8), TR(0, -0.2, 0), { col: P.sub, pbr: CLOTH }); },
  crossbow(w, P) { w(geo.box(0.62, 0.05, 0.055), TR(0.16, 0.05, 0), { col: P.dark, pbr: METAL }); w(geo.box(0.5, 0.02, 0.07), TR(0.2, 0.085, 0), { col: P.trim, pbr: METAL }); w(geo.box(0.46, 0.014, 0.018), TR(0.22, 0.1, 0), { col: P.glow, pbr: GLOW }); w(geo.cyl(0.018, 0.022, 0.14, 8), TR(0, -0.02, 0), { col: P.dark, pbr: WOOD }); for (const z of [1, -1]) { w(geo.tube([[0.4, 0.05, 0], [0.42, 0.05, z * 0.13], [0.34, 0.05, z * 0.3], [0.2, 0.05, z * 0.4]], 0.018, 16, 8, (t) => 1.2 - t * 0.85), null, { col: P.trim, pbr: METAL }); w(geo.tube([[0.2, 0.06, z * 0.4], [0.08, 0.07, z * 0.18], [0.0, 0.085, 0]], 0.004, 6, 5), null, { col: P.glow, pbr: GLOW }); for (let i = 0; i < 2; i++) w(geo.blade([[0, 0], [0.04, 0.06, 0.01, 0.18], [-0.02, 0.06, -0.015, 0]], 0.005, 0.005), TR(0.36 - i * 0.05, 0.06, z * (0.14 + i * 0.1), z * 1.2, 0, -0.5), { col: P.sub, pbr: METAL }); } w(geo.cone(0.03, 0.12, 6), TR(0.53, 0.06, 0, 0, 0, -Math.PI / 2), { col: P.trim, pbr: METAL }); w(geo.box(0.14, 0.09, 0.045), TR(-0.16, 0.02, 0, 0, 0, 0.3), { col: P.main, pbr: METAL }); },
  scythe(w, P) { w(geo.tube([[0, -0.72, 0], [0.02, -0.3, 0], [0, 0.2, 0], [-0.03, 0.7, 0], [0.02, 1.12, 0]], 0.018, 26, 8), null, { col: P.dark, pbr: [0.5, 0.35, 0] }); for (const y of [-0.5, 0.1, 0.55]) w(geo.cyl(0.026, 0.026, 0.05, 8), TR(y > 0.4 ? -0.02 : 0.01, y, 0), { col: P.trim, pbr: METAL }); w(geo.blade([[-0.06, 1.0], [0.1, 1.28, 0.36, 1.16], [0.62, 1.06, 0.78, 0.66], [0.56, 0.92, 0.36, 0.98], [0.16, 1.04, 0.06, 0.92]], 0.016, 0.026), null, { col: '#d4ecfb', pbr: [0.5, 0.16, 0.12] }); w(geo.blade([[0.1, 0.98], [0.36, 1.0, 0.5, 0.92], [0.66, 0.82, 0.76, 0.67], [0.6, 0.88, 0.46, 0.98], [0.3, 1.07, 0.1, 1.02]], 0.02, 0.006), null, { col: P.glow, pbr: [0, 0.2, 1.5] }); const R = new Rand(4); for (let i = 0; i < 7; i++) w(geo.cry(0.022, R.r(0.1, 0.24)), TR(R.r(-0.1, 0.1), 1.1 + R.r(-0.05, 0.1), R.r(-0.03, 0.03), R.r(-0.4, 0.4), 0, R.r(0, 1.5)), { col: lite(P.glow, 0.4), pbr: [0.1, 0.12, 0.6] }); w(geo.cry(0.02, 0.14), TR(0, -0.79, 0, Math.PI), { col: P.glow, pbr: [0, 0.2, 1] }); },
};
function dressUp(G, L, P) {
  const f = L.sex === 'f'; if (L.skirt) skirt(G, L.skirt, f); if (L.cape) cape(G, L.cape); if (L.sleeve) sleeves(G, L.sleeve); if (L.pauldron) pauldrons(G, L.pauldron, P); const i0 = G.list.length; if (L.crown) crown(G, L.crown, P); if (L.tail) tail(G, L.tail, P); const dy = G.s.top - 1.832; for (const g of G.list.slice(i0)) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + dy * smooth(1.3, 1.6, p.getY(i))); }
  // waist: belt, buckle, hanging sash and jade pendants
  G.add(geo.tor(1, 0.1, TAU, 36), TR(0, 1.03, -0.012, Math.PI / 2, 0, 0, [f ? 0.15 : 0.168, f ? 0.118 : 0.134, 0.2]), 'pelvis', { col: P.trim, pbr: METAL }); G.add(geo.sph(0.034), TR(0, 1.03, f ? 0.115 : 0.135, 0, 0, 0, [1.2, 1, 0.5]), 'pelvis', { col: P.trim, pbr: METAL }); G.add(geo.sph(0.02), TR(0, 1.03, f ? 0.128 : 0.15, 0, 0, 0, [1.1, 1, 0.6]), 'pelvis', { col: P.glow, pbr: [0, 0.2, 1.2] });
  const pn = (x, w, l, z, reg = 'panel') => G.add(grid(4, 10, (u, v, o) => { o[0] = x + (u - 0.5) * w * (1 + v * 0.25); o[1] = 1.02 - v * l; o[2] = z + v * (L.skirt ? L.skirt.r - 0.15 : 0.06) * 0.9 + 0.012; }), null, (X, y) => { const d = smooth(1, 0.7, y) * 0.7; return [['pelvis', 1 - d], ['thigh_l', d / 2], ['thigh_r', d / 2]]; }, { reg, sway: (u, v) => (1 - v) * 0.7 }); pn(0, 0.13, L.top === 'robe' ? 0.74 : 0.5, f ? 0.12 : 0.14); for (const x of [-1, 1]) lock(G, [[x * 0.12, 1.01, 0.09], [x * 0.14, 0.92, 0.12], [x * 0.15, 0.82, 0.14], [x * 0.155, 0.7, 0.15]], 0.008, P.trim, P.glow, 0.0, 'white');
  for (const g of G.list.slice(-2)) { const a = g.attributes.skinIndex.array, w = g.attributes.skinWeight.array; for (let i = 0; i < a.length; i += 4) { a[i] = G.s.idx.pelvis; w[i] = 1; w[i + 1] = w[i + 2] = w[i + 3] = 0; } }
  if (L.ribbon) { for (const sd of [1, -1]) G.add(grid(3, 26, (u, v, o) => { const a = v * 2.2, x = sd * (0.14 + Math.sin(a * 1.1) * 0.3), w = (u - 0.5) * 0.075; o[0] = x + w * 0.4; o[1] = 1.5 - v * 1.05 + Math.sin(v * 9) * 0.04 + w; o[2] = -0.13 - Math.sin(v * 3.1) * 0.2; }), null, (x, y) => { const t = smooth(1.45, 0.9, y); return [['spine_03', 1 - t * 0.7], ['pelvis', t * 0.7]]; }, { reg: 'ribbon', pbr: [0, 0.4, 0.22], sway: (u, v) => (1 - v) * 1.3 }); }
  if (L.scarf) { G.add(geo.tor(0.085, 0.034, TAU, 20), TR(0, 1.505, -0.02, Math.PI / 2 + 0.15), [['spine_03', 0.5], ['neck_01', 0.5]], { col: P.main, pbr: CLOTH }); for (const sd of [1, -1]) G.add(grid(3, 18, (u, v, o) => { o[0] = sd * (0.05 + v * 0.1) + (u - 0.5) * (0.06 + v * 0.06); o[1] = 1.5 - v * 0.5; o[2] = -0.1 - v * 0.42; }), null, 'spine_03', { reg: 'ribbon', pbr: [0, 0.5, 0.15], sway: (u, v) => (1 - v) * 1.5 }); }
  if (L.mask) G.add(grid(10, 6, (u, v, o) => { const a = (u - 0.5) * 2.3; o[0] = Math.sin(a) * 0.079; o[1] = 1.672 - v * 0.09; o[2] = 0.01 + Math.cos(a) * 0.1 - v * 0.018; }), null, 'Head', { col: P.dark, pbr: [0.2, 0.5, 0] });
  if (L.feathers) for (let i = 0; i < 9; i++) { const k = i - 4; G.add(grid(3, 16, (u, v, o) => { const w = 0.16 * Math.sin(Math.min(1, v * 1.1 + 0.1) * 2.9); o[0] = k * 0.028 + Math.sin(k * 0.2) * v * 1.25 + (u - 0.5) * w; o[1] = 1.02 - v * (0.92 - Math.abs(k) * 0.05) + Math.sin(v * 3) * 0.06; o[2] = -0.15 - Math.sin(v * 1.4) * (0.46 - Math.abs(k) * 0.03); }), null, (x, y) => [['pelvis', 1]], { reg: 'feather', pbr: [0.12, 0.45, 0.28], sway: (u, v) => (1 - v) * 1.15 }); }
  if (L.quiver) { G.add(geo.cyl(0.05, 0.06, 0.42, 12), TR(0.06, 1.33, -0.2, 0, 0, 0.5), 'spine_03', { reg: 'plate', pbr: [0.4, 0.5, 0] }); for (let i = 0; i < 5; i++) G.add(geo.box(0.03, 0.12, 0.003), TR(-0.06 + i * 0.012, 1.58 + (i % 2) * 0.02, -0.2 + (i - 2) * 0.016, 0, i, 0.5), 'spine_03', { col: i % 2 ? P.sub : P.glow, pbr: [0, 0.6, 0.3] }); }
  if (L.shield) { const m = G.grip('l').multiply(TR(0, 0, -0.1)); const mm = (a) => new T.Matrix4().multiplyMatrices(m, a || TR()); const o = 'lowerarm_l'; G.add(geo.dome(0.36, 0.36), mm(TR(-0.1, 0, 0.18, -Math.PI / 2, 0, 0, [1, 0.75, 1.2])), o, { reg: 'plate', pbr: METAL }); G.add(geo.tor(0.325, 0.022), mm(TR(-0.1, 0, 0.07, 0, 0, 0, [1, 1.2, 1])), o, { col: P.trim, pbr: METAL }); G.add(geo.sph(0.075), mm(TR(-0.1, 0, -0.085, 0, 0, 0, [1, 1, 0.5])), o, { col: P.trim, pbr: METAL }); G.add(geo.sph(0.045), mm(TR(-0.1, 0, -0.115, 0, 0, 0, [1, 1, 0.5])), o, { col: P.glow, pbr: GLOW }); }
  const gr = G.grip('r'), gl = G.grip('l'), R_ = (g, m, o) => G.add(g, new T.Matrix4().multiplyMatrices(gr, m || TR()), 'hand_r', o), L_ = (g, m, o) => G.add(g, new T.Matrix4().multiplyMatrices(gl, m || TR()), 'hand_l', o); WEAPONS[L.weapon]?.(R_, P, L_);
  if (L.orb === 'swords') for (let i = 0; i < 6; i++) WEAPONS.sword((g, m, o) => G.add(g, new T.Matrix4().multiplyMatrices(TR(0, 0, 0, 0, 0, Math.PI, 0.82), m || TR()), [[i, 1]], o), P); else if (L.orb === 'star') { G.add(new T.IcosahedronGeometry(0.075, 1), null, [[0, 1]], { col: P.glow, pbr: GLOW }); G.add(geo.tor(0.125, 0.006), TR(0, 0, 0, 1.2), [[0, 1]], { col: P.trim, pbr: METAL }); G.add(geo.tor(0.15, 0.005), TR(0, 0, 0, 0.3, 0.6), [[0, 1]], { col: P.trim, pbr: METAL }); for (let i = 1; i < 6; i++) G.add(new T.OctahedronGeometry(0.026), null, [[i, 1]], { col: i % 2 ? P.trim : P.glow, pbr: [0, 0.2, 1.4] }); } else if (L.orb === 'water') { G.add(geo.sph(0.085, 18, 14), null, [[0, 1]], { col: P.glow, pbr: [0.1, 0.08, 0.7] }); for (let i = 1; i < 6; i++) G.add(geo.sph(0.02 + (i % 3) * 0.008), null, [[i, 1]], { col: lite(P.glow, 0.3), pbr: [0.1, 0.08, 0.6] }); } else G.add(geo.sph(0.0001, 3, 2), null, [[0, 1]], {});
}

return {Gear,paintBody,paintGear,BW,BH,dressUp,WEAPONS,GEO,TR,grid,skirt,crown};
})();
const {Poise} = (() => {
/** Costume showcase acting. Add small upper-body gestures to the captured
 * motion, in model space, without moving the planted feet or the display root. */


// Twist, cant, free arm elevation, elbow, wrist yaw, trailing arm, smile.
const stances = {
  lingxiao: [-.35,-.052,.19,-.67,-.94,-.13,.18],
  yueying:  [-.33,.037,.19,-.45,.38,-.31,.04],
  xingli:   [ .52,.039,.31,-.89,-.58,-.21,.52],
  zhuguang: [-.28,-.047,.27,-.09,-.15,-.24,.32],
  zhenyue:  [-.26,-.041,.19,-.17,.18,-.28,.05],
  lingxi:   [ .46,.038,.38,-1.04,-.51,-.18,.62],
  yanhuang: [-.29,-.04,.25,-.75,-.87,-.26,.29],
  jianchen: [-.39,-.052,.26,-.61,-.62,-.16,.12],
  leisun:   [ .51,.055,0,0,0,0,.42],
  xuanming: [-.31,.053,.29,-.51,-.29,-.12,.02]
};
const axis = new T.Euler(), q = new T.Quaternion(), inv = new T.Quaternion();
const turn = new T.Quaternion(), root = new T.Quaternion();
const joints = ['spine_01','spine_02','spine_03','upperarm_l','lowerarm_l','upperarm_r','hand_l','hand_r'];

class Poise {
  constructor(m) {
    this.m=m;
    this.bones=joints.map(k=>m.b[k]);
    this.open=[];
    if(m.L.top==='robe') for(const name of m.a.av.names) {
      if (!/^(index|middle|ring|pinky)_0[123]_l$/.test(name)) continue;
      const b=m.b[name];
      const local=m.a.av.rest[b.parent.name].clone().invert().multiply(m.a.av.rest[name]);
      this.open.push([b,new T.Quaternion().setFromRotationMatrix(local)]);
      this.bones.push(b);
    }
    this.before=this.bones.map(b=>b.quaternion.clone());
    this.t=0;
    this.profile=stances[m.id] || stances.xingli;
    this.active=false;
    m.gazeT=.96;
  }
  reset() {
    if (!this.active) return;
    this.bones.forEach((b,i)=>b.quaternion.copy(this.before[i]));
    this.active=false;
  }
  apply(dt,weight) {
    this.t+=dt;
    const m=this.m, t=this.t, [twist,tilt,arm,elbow,yaw,trail,smile]=this.profile;
    const breath=Math.sin(t*1.95), glance=Math.sin(t*.95), answer=Math.sin(t*.63);
    const rise=Math.exp(-2.6*t), follow=Math.sin(t*1.5)*.04;
    const eye=Math.max(-.45,Math.min(.45,Math.sin(m.group.rotation.y)*.78));
    const look=this.look??={y:0,p:0,r:0};
    look.y=-eye+.098*glance+rise*.34;
    look.p=.034+.025*answer+.13*rise;
    look.r=tilt*1.15+.022*Math.sin(t*.78);
    if(!m.look || m.look===look) m.look=look;
    m.expression=smile*(.8+.19*answer)*weight;
    if(weight<.001) return;
    this.active=true;
    m.body.getWorldQuaternion(root);
    this.bones.forEach((b,i)=>this.before[i].copy(b.quaternion));
    function pose(b,x,y,z) {
      b.parent.getWorldQuaternion(q);
      inv.copy(q).invert().multiply(root);
      turn.setFromEuler(axis.set(x*weight,y*weight,z*weight,'YXZ'));
      q.copy(inv).multiply(turn).multiply(inv.invert());
      b.quaternion.premultiply(q);
    }
    const B=this.bones;
    const twistNow=twist+.051*answer-.18*rise;
    for(let i=0;i<3;i++) pose(B[i],(-.034-.029*breath)/3,twistNow/3,tilt/3);
    if(m.id!=='leisun') {
      pose(B[3],-.1+follow,.09,arm+.04*glance);
      pose(B[4],elbow+.06*breath,yaw+.08*answer,follow);
      pose(B[5],-.06+.04*glance,-.05,trail-follow);
      if(m.id==='lingxiao') pose(B[7],-.02,.03,-.64+follow);
      if(m.L.top==='robe') {
        pose(B[6],-.14,.29,-.22+follow);
        for(const [b,q0] of this.open) b.quaternion.slerp(q0,.83*weight);
        if(m.L.orb==='star'||m.L.orb==='water') pose(B[7],-.04,.05,.67+follow);
      }
    }
  }
}

return {Poise};
})();
const {source,heroPatch,heroAssets,HeroModel} = (() => {
/** Hero construction: licensed CC0 base bodies + painted garment shell + procedural Eastern armour, cloth, hair and weapons, all bound to one skeleton. */






const V = (x, y, z) => new T.Vector3(x, y, z);
const SRC = {}; // per sex: rest skeleton + de-quantised geometry
/** Converts a (possibly quantised) skinned mesh to model-space metres. */
function bake(mesh) {
  const sk = mesh.skeleton, D = new T.Matrix4().multiplyMatrices(sk.bones[0].matrixWorld, sk.boneInverses[0]), g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), nm = new T.Matrix3().getNormalMatrix(D), v = V(0, 0, 0);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(D).toArray(pos, i * 3); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, i * 3); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(pos, 3)); o.setAttribute('normal', new T.BufferAttribute(nor, 3)); const U = g.attributes.uv, uv = new Float32Array(n * 2); if (U) for (let i = 0; i < n; i++) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); } o.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const J = g.attributes.skinIndex, W = g.attributes.skinWeight, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) { si[i * 4 + k] = J.getComponent(i, k); s += sw[i * 4 + k] = W.getComponent(i, k); } for (let k = 0; k < 4; k++) sw[i * 4 + k] /= s || 1; } o.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); o.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); o.setIndex(g.index ? Array.from(g.index.array) : [...Array(n).keys()]); o.userData.names = sk.bones.map((b) => b.name); return o;
}
function source(sex) {
  if (SRC[sex]) return SRC[sex]; const S = sex === 'f' ? 'Female' : 'Male', s = { parts: {} }, take = (name) => { const sc = A.glb[name].scene; sc.updateMatrixWorld(true); sc.traverse((m) => { if (m.isSkinnedMesh) { const g = bake(m); g.userData.mat = m.material; s.parts[m.name + '|' + m.material.name] = g; s.parts[name + ':' + m.name] = g; if (name.endsWith('_Base') && !s.bones) s.bones = m.skeleton.bones; } }); };
  take(S + '_Base'); take(S + '_Ranger'); take(S + '_Peasant'); for (const h of ['Hair_Beard', 'Hair_Buns', 'Hair_Long', 'Hair_SimpleParted', 'Hair_Buzzed']) take(h);
  const root = s.bones.find((b) => !b.parent?.isBone); s.root = root; s.names = s.bones.map((b) => b.name); s.idx = Object.fromEntries(s.names.map((n, i) => [n, i])); s.rest = s.bones.map((b) => b.matrixWorld.clone()); { const b = Object.entries(s.parts).find(([k]) => /uper[hH]ero_(Fem|M)ale\|/.test(k))[1]; b.computeBoundingBox(); s.top = b.boundingBox.max.y; } s.at = (n) => V(0, 0, 0).setFromMatrixPosition(s.rest[s.idx[n]]); for (const g of new Set(Object.values(s.parts))) { const a = g.attributes.skinIndex.array, nm = g.userData.names; if (nm.some((n, i) => s.names[i] !== n)) for (let i = 0; i < a.length; i++) a[i] = s.idx[nm[a[i]]] ?? 0; } return (SRC[sex] = s);
}
const find = (s, re) => { const k = Object.keys(s.parts).find((k) => re.test(k)); return s.parts[k]; };
function filter(g, keep) { const o = g.clone(), ix = g.index.array, r = []; for (let i = 0; i < ix.length; i += 3) if (keep(ix[i], ix[i + 1], ix[i + 2])) r.push(ix[i], ix[i + 1], ix[i + 2]); o.setIndex(r); return o; }

/** Shared look for every hero material: rim light, hit flash, dissolve, stealth, secondary cloth motion. */
function heroPatch(m, u, o = {}) {
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uTime: shared.time, uFlash: u.flash, uRim: u.rim, uDis: u.dis, uLag: u.lag, uGlow: u.glow, uPow: u.pow });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec4 uLag; varying vec3 vRest; ${o.gear ? 'attribute vec3 pbrv; attribute float sway; varying vec3 vPb;' : ''}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;' + (o.gear ? 'vPb=pbrv;' : '')).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + (o.gear ? `{ float k=sway*sway; float f=1.+length(uLag.xz)*.6; transformed.x+=k*(uLag.x*.16+sin(uTime*2.1*f+position.y*5.+position.x*3.)*.035*f); transformed.z+=k*(uLag.z*.16+cos(uTime*1.7*f+position.y*4.+position.x*5.)*.03*f); transformed.y+=k*(uLag.y*.12+length(uLag.xz)*.055); }` : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTime,uDis,uPow; uniform vec4 uFlash; uniform vec3 uRim,uGlow; varying vec3 vRest; ${o.gear ? 'varying vec3 vPb;' : ''} float hh(vec3 p){ return fract(sin(dot(floor(p*46.),vec3(12.9,78.2,37.7)))*43758.5); }`)
      .replace('#include <color_fragment>', (o.lum ? 'diffuseColor.rgb = vec3(pow(clamp(dot(diffuseColor.rgb,vec3(.3,.59,.11))*4.6,.12,1.7),.8));\n' : '') + '#include <color_fragment>\nif(uDis>0.){ float d=hh(vRest)*.35+clamp(vRest.y*.36,0.,.65); if(d<uDis) discard; }')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.gear ? 'metalnessFactor=vPb.x; roughnessFactor=clamp(vPb.y,.12,1.);' : ''))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.); totalEmissiveRadiance+=uRim*fr*.34*(.4+diffuseColor.rgb)+uFlash.rgb*uFlash.a*(.35+fr); totalEmissiveRadiance+=uGlow*uPow*fr*1.5; ${o.gear ? 'totalEmissiveRadiance+=diffuseColor.rgb*vPb.z*(.85+.15*sin(uTime*3.+vRest.y*6.));' : ''} if(uDis>0.){ float d=hh(vRest)*.35+clamp(vRest.y*.36,0.,.65); totalEmissiveRadiance+=uGlow*4.*smoothstep(.09,0.,d-uDis); }`);
  }; m.customProgramCacheKey = () => 'hero' + (o.gear ? 'g' : '') + (o.lum ? 'l' : ''); return m;
}
const cache = new Map();
/** Geometry + textures for one hero/skin, reused by every instance. */
function heroAssets(id, skin = 0) {
  const key = id + skin; if (cache.has(key)) return cache.get(key); const L = LOOKS[id], P = palette(id, skin), s = source(L.sex), body = find(s, /uper[hH]ero_(Fem|M)ale\|/), n = body.attributes.position.count, pos = body.attributes.position, nor = body.attributes.normal;
  const cv = document.createElement('canvas'); cv.width = BW; cv.height = BH; const alpha = paintBody(cv, L, P, s); const tBody = new T.CanvasTexture(cv); tBody.colorSpace = T.SRGBColorSpace; tBody.anisotropy = 8;
  const uv = new Float32Array(n * 2), cov = new Uint8Array(n); for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), back = nor.getZ(i) < 0 ? 0.5 : 0; uv[i * 2] = back + Math.max(0.002, Math.min(0.498, (x + 0.8) / 3.2)); uv[i * 2 + 1] = y / 1.6; cov[i] = y < 1.6 ? alpha(uv[i * 2], uv[i * 2 + 1]) : 0; }
  const footY = L.feet === 'Ranger' ? 0.3 : 0.11, feetCut = (i) => pos.getY(i) < footY; const shell = filter(body, (a, b, c) => (cov[a] || cov[b] || cov[c]) && !(feetCut(a) && feetCut(b) && feetCut(c))); // seam triangles get one projection side each
  { const g = shell.toNonIndexed(), p = g.attributes.position, m = g.attributes.normal, u = new Float32Array(p.count * 2), np = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 3) { const b = m.getZ(i) + m.getZ(i + 1) + m.getZ(i + 2) < 0 ? 0.5 : 0; for (let k = i; k < i + 3; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), o = L.top === 'armor' ? 0.017 : 0.011; u[k * 2] = b + Math.max(0.002, Math.min(0.498, (x + 0.8) / 3.2)); u[k * 2 + 1] = y / 1.6; const t = y > 1.46 && Math.abs(x) < 0.12 ? 0.4 : 1, hand = Math.abs(x) > 0.68 ? 0.25 : 1; np[k * 3] = x + m.getX(k) * o * t * hand; np[k * 3 + 1] = y + m.getY(k) * o * t * hand; np[k * 3 + 2] = z + m.getZ(k) * o * t * hand; } } g.setAttribute('uv', new T.BufferAttribute(u, 2)); g.setAttribute('position', new T.BufferAttribute(np, 3)); shell.copy(g); }
  const skin_ = filter(body, (a, b, c) => !(cov[a] && cov[b] && cov[c]) && !(feetCut(a) && feetCut(b) && feetCut(c)));
  const outfit = []; const addO = (re, tint) => { const g = find(s, re); if (!g) return; const o = g.clone(); o.userData = {}; const c = new T.Color(tint), a = new Float32Array(o.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } o.setAttribute('color', new T.BufferAttribute(a, 3)); outfit.push(o); return g.userData.mat; };
  let oMat = null; if (L.feet === 'Ranger') { oMat = addO(/Ranger_Feet/, P.dark); if (L.bracer) addO(/Ranger_Arms_Bracer/, P.trim); } else oMat = addO(/Peasant_Feet/, P.sub);
  const gear = new Gear(s, L, P); dressUp(gear, L, P, s); const hair = find(s, new RegExp(L.hair + '\\|')); gear.addHair(hair, P); if (L.beard) gear.addHair(find(s, /Hair_Beard\|/), P); const gc = document.createElement('canvas'); gc.width = gc.height = 1024; paintGear(gc, L, P); const tGear = new T.CanvasTexture(gc); tGear.colorSpace = T.SRGBColorSpace; tGear.anisotropy = 8;
  const eyes = find(s, /^Eyes\|/), brows = find(s, /^Eyebrows\|/); const out = { L, P, s, key, geo: { skin: skin_, shell, outfit: U.mergeGeometries(outfit, false), gear: gear.build(), eyes, brows }, tex: { body: tBody, gear: tGear }, src: { skin: body.userData.mat, outfit: oMat, eyes: eyes.userData.mat, brows: brows.userData.mat } }; for (const g of Object.values(out.geo)) { g.boundingSphere = new T.Sphere(V(0, 1, 0), 2.4); } cache.set(key, out); return out;
}
/** Live hero instance. `group` sits at the unit position, facing +Z. */
class HeroModel {
  constructor(id, skin = 0, { shadow = true } = {}) {
    const a = (this.a = heroAssets(id, skin)), s = a.s; this.id = id; this.L = a.L; this.P = a.P; this.group = new T.Group(); this.body = new T.Group(); this.group.add(this.body); const root = s.root.clone(true); this.body.add(root); const map = {}; root.traverse((b) => { if (b.isBone) map[b.name] = b; }); this.b = map; this.rootBone = root; const bones = s.names.map((n) => map[n]);
    for (let i = 0; i < 6; i++) { const b = new T.Bone(); b.name = 'x' + i; this.body.add(b); bones.push(b); } this.x = bones.slice(-6); const inv = s.rest.map((m) => m.clone().invert()); for (let i = 0; i < 6; i++) inv.push(new T.Matrix4()); const sk = (this.skel = new T.Skeleton(bones, inv));
    this.u = { flash: { value: new T.Vector4(1, 1, 1, 0) }, rim: { value: new T.Color(0.9, 0.95, 1) }, dis: { value: 0 }, lag: { value: new T.Vector4() }, glow: { value: new T.Color(a.P.glow) }, pow: { value: 0 } }; const u = this.u, std = (o) => new T.MeshStandardMaterial(o);
    const M = { skin: heroPatch(std({ map: a.src.skin.map, normalMap: a.src.skin.normalMap, roughness: 0.62, color: new T.Color(a.P.skin).multiplyScalar(a.L.sex === 'f' ? 1.75 : 1.5) }), u), shell: heroPatch(std({ map: a.tex.body, bumpMap: a.tex.body, bumpScale: 1.4, alphaTest: 0.5, roughness: a.L.top === 'armor' ? 0.48 : 0.72, metalness: a.L.top === 'armor' ? 0.35 : 0.05, side: T.DoubleSide }), u), outfit: heroPatch(std({ map: a.src.outfit.map, normalMap: a.src.outfit.normalMap, vertexColors: true, roughness: 0.55, metalness: 0.25 }), u, { lum: 1 }), gear: heroPatch(std({ map: a.tex.gear, bumpMap: a.tex.gear, bumpScale: 1.2, vertexColors: true, alphaTest: 0.4, side: T.DoubleSide }), u, { gear: 1 }), eyes: heroPatch(std({ map: a.src.eyes.map, roughness: 0.15, color: 0xffffff }), u), brows: heroPatch(std({ map: null, color: new T.Color(a.P.hair).multiplyScalar(0.8), roughness: 0.8 }), u) };
    this.meshes = []; for (const [k, g] of Object.entries(a.geo)) { const m = new T.SkinnedMesh(g, M[k]); m.bind(sk, new T.Matrix4()); m.castShadow = shadow && k !== 'eyes' && k !== 'brows'; m.receiveShadow = true; m.frustumCulled = false; m.boundingSphere = new T.Sphere(V(0, 1, 0), 3); this.body.add(m); this.meshes.push(m); } this.mats = M; this.body.scale.set((a.L.wide || 1) * a.L.scale, a.L.scale, (a.L.wide || 1) * a.L.scale); this.vel = V(0, 0, 0); this.lag = V(0, 0, 0); this.t = Math.random() * 9;
  }
  setOpacity(o) { const tr = o < 0.99; for (const m of Object.values(this.mats)) { m.transparent = tr; m.opacity = o; m.depthWrite = true; } for (const m of this.meshes) m.castShadow = !tr && !['eyes', 'brows'].includes(m.name); }
  /** Secondary motion: cloth lag in model space, floating accessories. */
  motion(dt, vx, vz, yaw, vy = 0) {
    this.t += dt; const c = Math.cos(yaw), s = Math.sin(yaw), lx = -(vx * c - vz * s), lz = -(vx * s + vz * c), k = 1 - Math.exp(-dt * 7); this.lag.x += (T.MathUtils.clamp(lx * 0.22, -2, 2) - this.lag.x) * k; this.lag.z += (T.MathUtils.clamp(lz * 0.22, -2.4, 2) - this.lag.z) * k; this.lag.y += (T.MathUtils.clamp(-vy * 0.4, -2, 2) - this.lag.y) * k; this.u.lag.value.set(this.lag.x, this.lag.y, this.lag.z, 0);
    const t = this.t, L = this.L, X = this.x; if (L.orb === 'swords') X.forEach((b, i) => { const a = (i - 2.5) * 0.36; b.position.set(Math.sin(a) * 0.62, 1.22 + Math.cos(a) * 0.3 + Math.sin(t * 1.6 + i) * 0.03, -0.36 - Math.abs(a) * 0.05 + this.lag.z * 0.06); b.rotation.set(0.16, 0, -a * 0.95 + Math.sin(t + i) * 0.03); }); else if (L.orb) { const a = t * 0.9; X[0].position.set(Math.sin(a) * 0.62, 1.2 + Math.sin(t * 1.7) * 0.07, Math.cos(a) * 0.62 + this.lag.z * 0.05); X[0].rotation.set(t * 0.7, t, 0); for (let i = 1; i < 6; i++) { const q = a + i * 1.2566; X[i].position.set(Math.sin(q) * 0.66, 1.05 + i * 0.06 + Math.sin(t * 1.3 + i) * 0.06, Math.cos(q) * 0.66); X[i].rotation.set(t, q, 0); } }
  }
  bonePos(n, v = new T.Vector3()) { return v.setFromMatrixPosition(this.b[n].matrixWorld); }
  dispose() { for (const m of Object.values(this.mats)) m.dispose(); this.skel.dispose(); this.group.removeFromParent(); }
}

return {source,heroPatch,heroAssets,HeroModel};
})();
const {clips,Animator} = (() => {
/** Layered hero animation: locomotion base + full/upper-body action overlays, with purpose-built bow poses. */



const LOWER = /^(root|pelvis|thigh|calf|foot|ball)/; const lib = {}; let built = false;
function strip(c, f, name) { const t = c.tracks.filter((k) => { const [n, p] = k.name.split('.'); return f(n, p); }); return new T.AnimationClip(name || c.name, c.duration, t); }
function clips() {
  if (built) return lib; built = true; for (const k of ['UAL1', 'UAL2']) for (const c of A.glb[k].animations) { const n = c.name.replace(/^.*\|/, ''); lib[n] ??= strip(c, (b, p) => p !== 'scale' && b !== 'root' && b !== 'Armature' && (p === 'quaternion' || b === 'pelvis'), n); lib[n + '^'] ??= strip(lib[n], (b) => !LOWER.test(b), n + '^'); } bowClips(); dressPose(); return lib;
}
/** The source rig has shorter legs. Correct floor contact in the idle clips
 *  once, and let the skirt hang naturally in a taller, asymmetric stance.
 *  Keep the action overlays and locomotion tracks untouched. */
function dressPose() {
  // strip() shares keyframe arrays with the loaded asset. Keep those pristine.
  const neutral = lib.Idle_Loop = lib.Idle_Loop.clone();
  lib.Pistol_Idle_Loop = lib.Pistol_Idle_Loop.clone();
  const ready = lib.Sword_Idle.clone();
  ready.name = 'Ceremonial_Idle';
  for (const tr of ready.tracks) {
    const same = neutral.tracks.find(t => t.name === tr.name);
    if (!same) continue;
    const sample = same.createInterpolant(), mix = LOWER.test(tr.name) ? .7 : .5;
    const values = tr.values, stride = tr.getValueSize();
    for (let i = 0; i < tr.times.length; i++) {
      const ref = sample.evaluate(tr.times[i] * neutral.duration / ready.duration);
      const at = i * stride;
      if (stride === 4) T.Quaternion.slerpFlat(values, at, values, at, ref, 0, mix);
      else for (let q = 0; q < stride; q++) values[at + q] += (ref[q] - values[at + q]) * mix;
    }
  }
  lib[ready.name] = ready;
  for (const [clip, lift] of [[neutral,.055], [lib.Pistol_Idle_Loop,.052], [ready,.067]]) {
    // Z is the rig's vertical axis, before conversion to Three.js world space.
    const y = clip.tracks.find(t => t.name === 'pelvis.position')?.values;
    if (y) for (let i = 2; i < y.length; i += 3) y[i] += lift;
  }
}
/** Authors draw/hold/release bow clips with two-bone IK on the licensed rig, starting from the sword idle stance. */
function bowClips() {
  const sc = A.glb.Male_Base.scene; let bones = null; sc.traverse((o) => { if (o.isSkinnedMesh && !bones) bones = o.skeleton.bones; }); const root0 = bones.find((b) => !b.parent?.isBone), root = root0.clone(true), B = {}; root.traverse((b) => (B[b.name] = b)); const H = new T.Group(); H.add(root); const mx = new T.AnimationMixer(H), ac = mx.clipAction(lib.Idle_Loop); ac.play(); mx.setTime(0.01);
  const wp = (b) => new T.Vector3().setFromMatrixPosition(b.matrixWorld), aim = (b, ch, dir) => { H.updateMatrixWorld(true); const o = wp(b), d = wp(ch).sub(o).normalize(), q = new T.Quaternion().setFromUnitVectors(d, dir.clone().normalize()), wq = b.getWorldQuaternion(new T.Quaternion()), pq = b.parent.getWorldQuaternion(new T.Quaternion()); b.quaternion.copy(pq.invert().multiply(q.multiply(wq))); H.updateMatrixWorld(true); };
  const ik = (u, l, h, tgt, pole) => { H.updateMatrixWorld(true); const o = wp(B[u]), a = wp(B[l]).distanceTo(o), b = wp(B[h]).distanceTo(wp(B[l])), v = tgt.clone().sub(o), d = Math.min(v.length(), a + b - 0.002), ca = (a * a + d * d - b * b) / (2 * a * d); v.normalize(); const pl = pole.clone().addScaledVector(v, -pole.dot(v)).normalize(); aim(B[u], B[l], v.clone().multiplyScalar(ca).addScaledVector(pl, Math.sqrt(Math.max(0, 1 - ca * ca)))); aim(B[l], B[h], tgt.clone().sub(wp(B[l]))); };
  const base = {}; for (const k in B) base[k] = B[k].quaternion.clone(); const pose = (lead, draw, yaw) => { for (const k in B) B[k].quaternion.copy(base[k]); for (const s of ['spine_01', 'spine_02', 'spine_03']) { H.updateMatrixWorld(true); const b = B[s], pq = b.parent.getWorldQuaternion(new T.Quaternion()), wq = b.getWorldQuaternion(new T.Quaternion()); b.quaternion.copy(pq.invert().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -yaw / 3)).multiply(wq)); } for (const s of ['neck_01', 'Head']) { H.updateMatrixWorld(true); const b = B[s], pq = b.parent.getWorldQuaternion(new T.Quaternion()), wq = b.getWorldQuaternion(new T.Quaternion()); b.quaternion.copy(pq.invert().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw / 2)).multiply(wq)); } H.updateMatrixWorld(true); const sh = wp(B.upperarm_l), t = new T.Vector3(0.02, 1.43, 0.15 + lead * 0.55); ik('upperarm_l', 'lowerarm_l', 'hand_l', t, new T.Vector3(0.6, -0.8, 0)); void sh; ik('upperarm_r', 'lowerarm_r', 'hand_r', new T.Vector3(-0.07, 1.45, 0.55 - draw * 0.52), new T.Vector3(-1, 0.25, -0.2)); aim(B.hand_l, B.middle_01_l || B.hand_l.children[0], new T.Vector3(0, 0.05, 1)); aim(B.hand_r, B.middle_01_r || B.hand_r.children[0], new T.Vector3(0.1, 0, 1)); const roll = (b) => { H.updateMatrixWorld(true); const q = b.getWorldQuaternion(new T.Quaternion()), d = new T.Vector3(0, 1, 0).applyQuaternion(q), z = new T.Vector3(0, 0, 1).applyQuaternion(q), u = new T.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(); z.addScaledVector(d, -z.dot(d)).normalize(); const a = Math.atan2(new T.Vector3().crossVectors(z, u).dot(d), z.dot(u)), pq = b.parent.getWorldQuaternion(new T.Quaternion()); b.quaternion.copy(pq.invert().multiply(new T.Quaternion().setFromAxisAngle(d, a)).multiply(q)); }; roll(B.hand_l); roll(B.hand_r); const o = {}; for (const k in B) if (!LOWER.test(k) && !/_0\d_/.test(k)) o[k] = B[k].quaternion.clone(); return o; };
  const mk = (name, dur, keys) => { const ps = keys.map(([t, ...a]) => [t, pose(...a)]), tr = Object.keys(ps[0][1]).map((k) => new T.QuaternionKeyframeTrack(k + '.quaternion', ps.map((p) => p[0]), ps.flatMap((p) => p[1][k].toArray()))); lib[name] = lib[name + '^'] = new T.AnimationClip(name, dur, tr); };
  mk('Bow_Shoot', 0.9, [[0, 0.7, 0.1, 0.5], [0.12, 1, 0.15, 1.05], [0.38, 1, 0.95, 1.15], [0.45, 1, 1, 1.15], [0.5, 1.03, 1.12, 1.2], [0.68, 1, 1.05, 1.1], [0.9, 0.8, 0.5, 0.6]]); mk('Bow_Hold', 1, [[0, 1, 0.98, 1.15], [0.5, 1, 1.02, 1.17], [1, 1, 0.98, 1.15]]); mx.stopAllAction();
}
/** action -> [clip, start, end, hit fraction, full body?] ; start/end trim in seconds (null = full) */
const ACT = {
  slash1: ['Sword_Regular_A'], slash2: ['Sword_Regular_B'], slash3: ['Sword_Regular_C', null, null, 1], stab: ['Sword_Attack'], thrust: ['Sword_Dash_RM', null, null, 1], smash: ['Sword_Regular_C', null, null, 1], cast: ['Spell_Simple_Shoot'], castUp: ['Spell_Simple_Enter'], throw: ['OverhandThrow'], shoot: ['Pistol_Shoot'], shootult: ['Pistol_Shoot'], block: ['Sword_Block'], dash: ['Sword_Dash_RM', null, null, 1], roll: ['Roll', null, null, 1], charge: ['Shield_Dash_RM', null, null, 1], leap: ['NinjaJump_Start', null, null, 1], spin: ['Sword_Regular_C', null, null, 1], ult: ['Spell_Simple_Enter', null, null, 1], ultloop: ['Spell_Simple_Idle_Loop'], hit: ['Hit_Chest'], knock: ['Hit_Knockback', null, null, 1], punch: ['Punch_Cross'], slam: ['Sword_Attack', null, null, 1], breath: ['Spell_Simple_Idle_Loop', null, null, 1], roar: ['Idle_FoldArms_Loop', null, null, 1] };
const STYLE = { spear: { idle: 'Ceremonial_Idle', atk: ['slash1', 'slash2', 'stab'] }, daggers: { idle: 'Ceremonial_Idle', atk: ['slash1', 'slash2', 'slash3'] }, starstaff: { idle: 'Idle_Loop', atk: ['cast'] }, lotus: { idle: 'Idle_Loop', atk: ['cast'] }, fan: { idle: 'Idle_Loop', atk: ['cast', 'slash2'] }, hammer: { idle: 'Ceremonial_Idle', atk: ['slash2', 'stab'] }, scythe: { idle: 'Ceremonial_Idle', atk: ['slash1', 'slash2', 'slash3'] }, jian: { idle: 'Idle_Loop', atk: ['slash1', 'slash2', 'slash3'] }, bow: { idle: 'Idle_Loop', atk: ['shoot'] }, crossbow: { idle: 'Pistol_Idle_Loop', atk: ['shoot'] } };
class Animator {
  constructor(model) { clips(); this.m = model; this.mx = new T.AnimationMixer(model.body); this.st = STYLE[model.L?.weapon] || STYLE.jian; this.bow = model.L?.weapon === 'bow'; this.idle = this.act(this.st.idle, 1); this.walk = this.act('Walk_Loop', 1); this.run = this.act('Jog_Fwd_Loop', 1); this.sprint = this.act('Sprint_Loop', 1); for (const a of [this.idle, this.walk, this.run, this.sprint]) { a.play(); a.setEffectiveWeight(0); } this.idle.setEffectiveWeight(1); this.mv = 0; this.over = []; this.spin = 0; this.spinV = 0; this.combo = 0; this.mode = 'live'; this.idle.time = Math.random() * 2; }
  act(n, loop) { const c = lib[n]; if (!c) { console.warn('missing clip', n); return this.mx.clipAction(lib.Idle_Loop); } const a = this.mx.clipAction(c.clone()); if (!loop) { a.setLoop(T.LoopOnce); a.clampWhenFinished = true; } return a; }
  /** Plays an action so it fits `dur` seconds. */
  play(kind, dur = 0.6, { hold = 0 } = {}) {
    const d = ACT[kind] || ACT.cast; let n = d[0], full = d[3]; if (this.bow && (kind === 'shoot' || kind === 'shootult')) n = 'Bow_Shoot'; const moving = this.mv > 0.35 && !full; const key = n + (moving ? '^' : ''); this.pool ??= {}; const L = (this.pool[key] ??= []); let o = L.find((x) => !x.on); if (!o) { if (L.length > 2) o = L[0]; else { o = { a: this.act(key, /Loop/.test(n)), on: false }; L.push(o); } }
    for (const x of this.over) x.out = Math.min(x.out, 0.09); o.on = true; o.w = 0; o.t = 0; o.out = 0.16; const cd = o.a.getClip().duration; o.dur = Math.max(0.16, dur) + hold; o.a.reset(); o.a.setEffectiveTimeScale(/Loop/.test(n) ? 1 : cd / Math.max(0.16, dur)); o.a.play(); if (!this.over.includes(o)) this.over.push(o); if (kind === 'spin') this.spinV = (Math.PI * 4) / dur; else if (kind === 'slash3') this.spinV = (Math.PI * 2) / Math.max(0.3, dur * 0.8); return o; }
  attack(iv) { const L = this.st.atk; this.play(L[this.combo++ % L.length], Math.min(0.85, iv * 0.92)); }
  death() { this.base = 'death'; this.one('Death01', 0.12); } one(n, f = 0.15, loop = false, ts = 1) { const a = this.act(n, loop); a.reset(); a.setEffectiveTimeScale(ts); a.setEffectiveWeight(1); a.play(); this.solo && (this.soloOld = this.solo); this.solo = { a, w: 0, f }; for (const x of this.over) x.out = 0.05; }
  clear() { if (this.solo) this.solo.gone = true; this.base = null; }
  update(dt, speed = 0, ms = 6) {
    const k = 1 - Math.exp(-dt * 11), tv = speed > 0.4 ? 1 : 0; this.mv += (tv - this.mv) * k; let keep = 1; if (this.solo) { const s = this.solo; s.w = s.gone ? s.w - dt / 0.2 : Math.min(1, s.w + dt / s.f); if (s.w <= 0) { s.a.stop(); this.mx.uncacheAction(s.a.getClip()); this.solo = null; } else keep = 1 - s.w; } if (this.soloOld) { this.soloOld.a.stop(); this.mx.uncacheAction(this.soloOld.a.getClip()); this.soloOld = null; }
    const sp = T.MathUtils.clamp((speed - 7.4) / 2, 0, 1), wk = T.MathUtils.clamp((3.2 - speed) / 1.5, 0, 1), b = keep + 1e-4; this.idle.setEffectiveWeight((1 - this.mv) * b); this.walk.setEffectiveWeight(this.mv * wk * b); this.run.setEffectiveWeight(this.mv * (1 - wk) * (1 - sp) * b); this.sprint.setEffectiveWeight(this.mv * (1 - wk) * sp * b); const rs = Math.max(0.7, speed / 5.1); this.run.setEffectiveTimeScale(rs); this.sprint.setEffectiveTimeScale(Math.max(0.8, speed / 8)); this.walk.setEffectiveTimeScale(Math.max(0.6, speed / 1.8)); if (this.solo) this.solo.a.setEffectiveWeight(Math.max(0.0001, this.solo.w));
    for (let i = this.over.length - 1; i >= 0; i--) { const o = this.over[i]; o.t += dt; const left = o.dur - o.t; if (o.out < 0.1 && left > o.out) o.dur = o.t + o.out; const w = Math.min(1, o.t / 0.07, Math.max(0, (o.dur - o.t) / o.out)); if (o.t >= o.dur) { o.a.stop(); o.on = false; this.over.splice(i, 1); continue; } o.a.setEffectiveWeight((w / (1.0001 - w)) * Math.max(0.02, keep)); }
    if (this.spinV) { this.spin += this.spinV * dt; const full = Math.PI * 2 * Math.round((this.spinV * 0.5) / this.spinV + 0.6); if (!this.over.length) { this.spinV = 0; this.spin = 0; } void full; } this.m.body.rotation.y = this.spinV ? this.spin : this.m.body.rotation.y * 0.8;
    this.poise?.reset();
    this.mx.update(dt);
    if (this.m.showcase) {
      this.poise ??= new Poise(this.m);
      let weight = (1 - this.mv) * keep;
      for (const o of this.over) weight /= 1 + o.a.getEffectiveWeight();
      this.poise.apply(dt, weight);
    }
  }
  debug(clip, t) { clips(); this.mx.stopAllAction(); const a = this.act(clip === 'idle' ? this.st.idle : clip, 1); a.reset().play(); a.setEffectiveWeight(1); this.mx.setTime(t); }
  dispose() { this.mx.stopAllAction(); this.mx.uncacheRoot(this.m.body); }
}

return {clips,Animator};
})();
// ====================================================================
// 世界补全层 wildcore —— build-wilds.mjs 将其注入 createWilds 作用域内。
// 可用外层符号：T / U / AS / A / shared / Batch / place / mul / box / lathe / cyl /
// prism / tube / crystalGeo / roof / octRoof / column / lantern / steps / railing /
// hall / pagoda / arch / crystalBase / aureole / mats / Rand / leafTexture /
// woodGeometry / barkMaterial / sprayTexture / sprayMesh / HeroModel / Animator /
// Poise / LOOKS / GLTFLoaderClass
// 返回：{ root, update(dt, time, pos, cam, quality), stats(), dispose() }
// ====================================================================
async function buildWilds(T, opts, deps) {
  opts = opts || {};
  deps = deps || {};
  const BASE = opts.base || deps.base || 'assets/canglan/';
  const FALLBACK = Array.from(new Set([BASE, 'assets/canglan/']));
  const CHR = opts.chrBase || 'assets/wilds/chr/';
  const CHR_FB = Array.from(new Set([CHR, 'assets/wilds/chr/']));
  const H = typeof opts.height === 'function' ? opts.height : () => 0;
  const isLand = typeof opts.land === 'function' ? opts.land : () => true;
  const siteMask = typeof opts.siteMask === 'function' ? opts.siteMask : () => false;
  const SITES = Array.isArray(opts.sites) ? opts.sites : [];
  const WARN = (typeof window !== 'undefined' ? (window.__WILD_WARN || (window.__WILD_WARN = [])) : []);
  const warn = (m) => { try { if (WARN.length < 80) WARN.push(String(m)); } catch (e) {} };
  const TAU = Math.PI * 2;
  const root = new T.Group();
  root.name = 'wilds';

  // --------------------------------------------------------------------
  // 1. 资源：canglan 贴图（8 组 PBR）→ env GLB → 角色 GLB（后台）
  // --------------------------------------------------------------------
  const ASSET_SETS = ['marble', 'block', 'sand', 'brick', 'metal', 'wood', 'roof', 'bark'];
  const ENV_NAMES = ['rock_moss_set_01', 'rock_moss_set_02', 'namaqualand_boulder_02', 'fern_02', 'shrub_02', 'tree_stump_01'];
  const CHAR_NAMES = ['Male_Base', 'Male_Ranger', 'Male_Peasant', 'Female_Base', 'Female_Ranger', 'Female_Peasant', 'Hair_Beard', 'Hair_Buns', 'Hair_Long', 'Hair_SimpleParted', 'Hair_Buzzed', 'UAL1', 'UAL2'];
  let ibLoader = null;
  async function loadBitmap(url) {
    if (!ibLoader) ibLoader = new T.ImageBitmapLoader();
    try { ibLoader.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) {}
    return await ibLoader.loadAsync(url);
  }
  async function loadTex(name) {
    for (const b of FALLBACK) {
      try { A.tex[name] = await loadBitmap(b + 'tex/' + name + '.webp'); return true; } catch (e) {}
    }
    warn('tex ' + name);
    return false;
  }
  const texJobs = [];
  for (const s of ASSET_SETS) for (const k of ['c', 'n']) texJobs.push(loadTex(s + '_' + k));
  await Promise.all(texJobs);
  try { mats(); } catch (e) { warn('mats ' + ((e && e.message) || e)); }

  // --------------------------------------------------------------------
  // 2. 植被几何模板（沿用 tower-royale foliage 的树冠/迎客松/竹丛算法，简化为标准材质）
  // --------------------------------------------------------------------
  function cardGeoW(cards) {
    const pos = [], nor = [], uv = [], col = [], idx = [];
    let n = 0;
    const M = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3();
    for (const c of cards) {
      q.setFromEuler(new T.Euler(c.rx, c.ry, c.rz));
      M.compose(new T.Vector3(c.x, c.y, c.z), q, new T.Vector3(c.s, c.s * (c.a || 1), c.s));
      const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
      for (const cr of corners) {
        const a = cr[0], b = cr[1];
        v.set(a, b, 0).applyMatrix4(M);
        pos.push(v.x, v.y, v.z);
        const nx = v.x - c.cx, ny = (v.y - c.cy) + 0.5, nz = v.z - c.cz, l = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / l, ny / l, nz / l);
        uv.push(a + 0.5, b + 0.5);
        const L = c.l == null ? 1 : c.l, tip = smooth(-0.2, 1.2, ny);
        col.push(L * (0.75 + 0.37 * tip), L * (0.85 + 0.22 * tip), L * (1.11 - 0.19 * tip));
      }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      n += 4;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  }
  function whiteGeoW(g) {
    const n = g.attributes.position.count;
    g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g;
  }
  function canopyTreeW(seed, o) {
    o = o || {};
    const blobs = o.blobs == null ? 7 : o.blobs, h = o.h == null ? 5 : o.h, spread = o.spread == null ? 2 : o.spread;
    const cards = o.cards == null ? 26 : o.cards, size = o.size == null ? 1.9 : o.size, trunk = o.trunk == null ? 0.26 : o.trunk;
    const R = new Rand(seed), tr = [], cs = [];
    const lean = R.r(-0.5, 0.5), top = [lean, h * 0.62, R.r(-0.3, 0.3)];
    tr.push(tube([[0, -0.4, 0], [lean * 0.15, h * 0.2, 0.05], [lean * 0.7, h * 0.42, 0], top], trunk, 8, 10, (t) => 1.5 - t * 0.85));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + R.n();
      tr.push(tube([[Math.cos(a) * 0.17, 0.52, Math.sin(a) * 0.17], [Math.cos(a + 0.21) * 0.52, 0.13, Math.sin(a + 0.21) * 0.52], [Math.cos(a) * 1.13, -0.24, Math.sin(a) * 1.13]], trunk * 0.58, 3, 5, (t) => 1.1 - t * 0.7));
    }
    for (let b = 0; b < blobs; b++) {
      const a = b * 2.4 + R.r(-0.4, 0.4);
      const d = b === 0 ? 0 : spread * R.r(0.6, 1);
      const y = h * (b === 0 ? 0.95 : R.r(0.53, 0.91));
      const cx = top[0] + Math.cos(a) * d, cz = top[2] + Math.sin(a) * d, r = size * R.r(0.75, 1.05);
      if (b) {
        const heel = [top[0] * 0.78, h * (0.43 + 0.052 * Math.sin(a)), top[2] * 0.7];
        const node = [(cx + top[0]) * 0.5 - Math.sin(a) * 0.22, (y + h * 0.45) * 0.5 + 0.2, (cz + top[2]) * 0.5 + Math.cos(a) * 0.22];
        tr.push(tube([heel, node, [cx, y, cz]], trunk * 0.42, 4, 5, (t) => 1.33 - 1.08 * t));
        tr.push(tube([node, [cx - 0.59 * Math.sin(a), y + 0.39, cz + 0.59 * Math.cos(a)]], trunk * 0.21, 2, 4, (t) => 1.1 - 0.98 * t));
      }
      for (let i = 0; i < cards; i++) {
        const u = R.r(-1, 1), th = R.r(0, TAU), qq = Math.sqrt(1 - u * u), rr = r * Math.cbrt(R.r(0.35, 1)) * 0.82, yy = Math.max(-0.45, u);
        cs.push({
          x: cx + Math.cos(th) * qq * rr, y: y + yy * rr * 0.55, z: cz + Math.sin(th) * qq * rr,
          cx: cx, cy: y - r * 0.35, cz: cz, s: r * R.r(0.75, 1.15),
          rx: R.r(-1.1, 1.1), ry: R.r(0, TAU), rz: R.r(0, TAU),
          l: 0.46 + 0.73 * smooth(-0.6, 0.8, yy * 0.8 + (y - h * 0.75) * 0.5),
        });
      }
    }
    return [U.mergeGeometries(tr.map(woodGeometry)), cardGeoW(cs)];
  }
  function pineTreeW(seed) {
    const R = new Rand(seed), cs = [], tr = [];
    const h = 5.6, tip = [0.9, h, 0.2], tk = [[0, -0.4, 0], [-0.35, h * 0.28, 0.1], [0.45, h * 0.6, -0.1], tip];
    tr.push(tube(tk, 0.24, 16, 7, (t) => 1.5 - t * 1.1));
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6;
      tr.push(tube([[Math.cos(a) * 0.1, 0.2, Math.sin(a) * 0.1], [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], [Math.cos(a) * 0.9, -0.25, Math.sin(a) * 0.9]], 0.12, 4, 5, (t) => 1.1 - t * 0.7));
    }
    const pads = [[0.9, h + 0.1, 0.2, 1.25], [-0.5, h * 0.86, 0.9, 1.0], [2.0, h * 0.8, -0.5, 1.2], [-1.7, h * 0.64, -0.2, 1.3], [1.5, h * 0.62, 1.2, 1.1], [0.2, h * 0.7, -1.6, 1.15], [-1.0, h * 0.46, 1.1, 0.95]];
    for (const pad of pads) {
      const x = pad[0], y = pad[1], z = pad[2], r = pad[3];
      const k = Math.min(0.9, (y / h) * 0.85), bx = k < 0.6 ? 0.1 : 0.5;
      tr.push(tube([[bx, y - 0.75, 0], [(x + bx) / 2, y - 0.25, z / 2], [x, y - 0.08, z]], 0.1, 6, 5, (t) => 1.2 - t * 0.8));
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4, d = r * Math.sqrt(i / 15) * 0.95;
        cs.push({
          x: x + Math.cos(a) * d, y: y + (1 - d / r) * 0.34 + R.r(-0.05, 0.08), z: z + Math.sin(a) * d,
          cx: x, cy: y - 1.6, cz: z, s: r * R.r(0.95, 1.25),
          rx: -Math.PI / 2 + R.r(-0.45, 0.45), ry: R.r(-0.45, 0.45), rz: R.r(0, TAU),
          l: 0.72 + 0.34 * (1 - d / r),
        });
      }
    }
    return [U.mergeGeometries(tr.map(woodGeometry)), cardGeoW(cs)];
  }
  function bambooClumpW(seed) {
    const R = new Rand(seed), stems = [], cs = [];
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, d = R.r(0.25, 1.05), h = R.r(3.6, 7.1);
      const x = Math.cos(a) * d, z = Math.sin(a) * d, bend = R.r(0.19, 1.15);
      const point = (t) => [x + Math.cos(a) * bend * t * t, h * t, z + Math.sin(a) * bend * t * t];
      stems.push(tube([[x, -3, z], point(0.1), point(0.56), point(1)], 0.069, 10, 6, (t) => 1.32 - t * 0.84).toNonIndexed());
      for (let j = 0; j < 8; j++) {
        const u = 0.24 + 0.106 * j + R.r(-0.03, 0.03), base = point(u);
        const angle = a + j * 2.4, L = R.r(0.4, 0.87), dx = L * Math.cos(angle), dz = L * Math.sin(angle);
        const tx = base[0] + dx, ty = base[1] + 0.34, tz = base[2] + dz;
        stems.push(tube([base, [tx - dx * 0.52, ty - 0.07, tz - dz * 0.52], [tx, ty, tz]], 0.023, 2, 3, (t) => 1.3 - t).toNonIndexed());
        for (const k of [0, 1]) cs.push({ x: tx, y: ty, z: tz, cx: base[0], cy: ty - 0.65, cz: base[2], s: R.r(1.25, 2.07), a: 0.84, rx: k ? -0.88 : 0.18, ry: R.r(0, TAU), rz: R.r(-0.4, 0.4), l: 0.6 + 0.58 * u });
      }
    }
    return [whiteGeoW(U.mergeGeometries(stems)), cardGeoW(cs)];
  }
  // 垂柳：斜干 + 顶部树冠 + 沿枝垂落的竖向柳条卡片
  function weepingTreeW(seed) {
    const R = new Rand(seed), tr = [], cs = [];
    const h = 4.9, lean = R.r(-0.7, 0.7), top = [lean, h * 0.66, R.r(-0.3, 0.3)];
    tr.push(tube([[0, -0.4, 0], [lean * 0.25, h * 0.22, 0.08], [lean * 0.75, h * 0.46, 0], top], 0.3, 8, 10, (t) => 1.5 - t * 0.85));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + R.n();
      tr.push(tube([[Math.cos(a) * 0.17, 0.52, Math.sin(a) * 0.17], [Math.cos(a + 0.21) * 0.6, 0.13, Math.sin(a + 0.21) * 0.6], [Math.cos(a) * 1.35, -0.24, Math.sin(a) * 1.35]], 0.17, 3, 5, (t) => 1.1 - t * 0.7));
    }
    // 顶部小树冠
    for (let b = 0; b < 4; b++) {
      const a = b * 1.9 + 0.3, d = b ? R.r(0.7, 1.7) : 0, y = h * (b ? R.r(0.74, 0.94) : 0.98);
      const cx = top[0] + Math.cos(a) * d, cz = top[2] + Math.sin(a) * d, r = R.r(1.15, 1.55);
      if (b) tr.push(tube([[top[0], h * 0.58, top[2]], [(cx + top[0]) / 2, y - 0.55, (cz + top[2]) / 2], [cx, y, cz]], 0.09, 4, 5, (t) => 1.2 - t));
      for (let i = 0; i < 12; i++) {
        const u = R.r(-1, 1), th = R.r(0, TAU), qq = Math.sqrt(1 - u * u), rr = r * Math.cbrt(R.r(0.4, 1)) * 0.8;
        cs.push({ x: cx + Math.cos(th) * qq * rr, y: y + Math.max(-0.4, u) * rr * 0.45, z: cz + Math.sin(th) * qq * rr, cx: cx, cy: y - r * 0.4, cz: cz, s: r * R.r(0.7, 1.05), rx: R.r(-1.0, 1.0), ry: R.r(0, TAU), rz: R.r(0, TAU), l: 0.55 + 0.35 * smooth(-0.5, 0.8, u) });
      }
    }
    // 垂落柳条：竖向长卡片，从冠层垂到离地 ~2.1m
    for (let i = 0; i < 46; i++) {
      const a = R.r(0, TAU), d = R.r(0.7, 2.9), x = top[0] + Math.cos(a) * d, z = top[2] + Math.sin(a) * d;
      const topY = h * R.r(0.74, 1.0), len = R.r(1.9, 3.0), w = R.r(0.75, 1.25);
      cs.push({ x: x, y: topY - len * 0.5, z: z, cx: x, cy: topY, cz: z, s: w, a: len / w, rx: R.r(-0.12, 0.12), ry: a + R.r(-0.5, 0.5), rz: R.r(-0.1, 0.1), l: 0.48 + 0.32 * (1 - (topY - (topY - len)) / 3) });
    }
    return [U.mergeGeometries(tr.map(woodGeometry)), cardGeoW(cs)];
  }
  // 梅树：低矮虬曲主干 + 稀疏横枝 + 少量花团
  function plumTreeW(seed) {
    const R = new Rand(seed), tr = [], cs = [];
    const h = 2.9, lean = R.r(-0.5, 0.5), top = [lean, h, R.r(-0.25, 0.25)];
    tr.push(tube([[0, -0.35, 0], [lean * 0.5, 0.5, 0.15], [-lean * 0.35, 1.35, -0.1], [lean * 0.3, 2.1, 0.05], top], 0.2, 10, 8, (t) => 1.45 - t * 0.9));
    for (let i = 0; i < 6; i++) {
      const a = i * 1.15 + R.r(-0.25, 0.25), y0 = 1.1 + R.r(0, 1.2), d = R.r(1.1, 2.1);
      const bx = top[0] * 0.4 + Math.cos(a) * d, bz = top[2] * 0.4 + Math.sin(a) * d, by = y0 + R.r(0.5, 1.1);
      tr.push(tube([[top[0] * 0.4, y0, top[2] * 0.4], [(top[0] * 0.4 + bx) / 2 + Math.sin(a) * 0.3, (y0 + by) / 2 + 0.12, (top[2] * 0.4 + bz) / 2 + Math.cos(a) * 0.3], [bx, by, bz]], 0.075, 5, 5, (t) => 1.15 - t * 0.85));
      for (let k = 0; k < 5; k++) {
        const u = R.r(-0.5, 0.5), th = R.r(0, TAU);
        cs.push({ x: bx + Math.cos(th) * u * 0.75, y: by + R.r(-0.25, 0.4), z: bz + Math.sin(th) * u * 0.75, cx: bx, cy: by - 0.3, cz: bz, s: R.r(0.9, 1.35), rx: R.r(-1.0, 1.0), ry: R.r(0, TAU), rz: R.r(0, TAU), l: 0.85 + R.r(0, 0.25) });
      }
    }
    for (let k = 0; k < 8; k++) cs.push({ x: top[0] + R.r(-0.7, 0.7), y: top[1] + R.r(-0.3, 0.5), z: top[2] + R.r(-0.7, 0.7), cx: top[0], cy: top[1] - 0.4, cz: top[2], s: R.r(1.0, 1.45), rx: R.r(-1.0, 1.0), ry: R.r(0, TAU), rz: R.r(0, TAU), l: 0.9 });
    return [U.mergeGeometries(tr.map(woodGeometry)), cardGeoW(cs)];
  }
  // 塔形针叶（柏/杉）：直主干 + 多层环状下垂卡片
  function spireTreeW(seed, o) {
    o = o || {};
    const h = o.h == null ? 6.8 : o.h, r = o.r == null ? 1.15 : o.r, tiers = o.tiers == null ? 9 : o.tiers, cards = o.cards == null ? 10 : o.cards;
    const R = new Rand(seed), tr = [], cs = [];
    tr.push(tube([[0, -0.4, 0], [0, h * 0.5, 0], [0, h, 0]], 0.2, 8, 7, (t) => 1.4 - t * 1.15));
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1;
      tr.push(tube([[Math.cos(a) * 0.1, 0.2, Math.sin(a) * 0.1], [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], [Math.cos(a) * 0.7, -0.24, Math.sin(a) * 0.7]], 0.09, 3, 5, (t) => 1.1 - t * 0.7));
    }
    for (let t = 0; t < tiers; t++) {
      const u = t / (tiers - 1), y = h * (0.2 + 0.78 * u), rr = r * (1.0 - 0.86 * u) + 0.14;
      for (let i = 0; i < cards; i++) {
        const a = i * (TAU / cards) + t * 0.53 + R.r(-0.15, 0.15), d = rr * R.r(0.55, 1);
        cs.push({ x: Math.cos(a) * d, y: y + R.r(-0.12, 0.12), z: Math.sin(a) * d, cx: 0, cy: y - 0.9, cz: 0, s: rr * R.r(0.75, 1.05), a: 0.9, rx: -0.55 + R.r(-0.25, 0.25), ry: a + Math.PI / 2, rz: R.r(-0.25, 0.25), l: 0.55 + 0.45 * u });
      }
    }
    for (let i = 0; i < 6; i++) cs.push({ x: R.r(-0.2, 0.2), y: h * 0.99 + R.r(-0.1, 0.1), z: R.r(-0.2, 0.2), cx: 0, cy: h * 0.8, cz: 0, s: 0.65, a: 1.3, rx: R.r(-0.5, 0.5), ry: R.r(0, TAU), rz: R.r(-0.3, 0.3), l: 1.0 });
    return [U.mergeGeometries(tr.map(woodGeometry)), cardGeoW(cs)];
  }
  // 枯木：无叶，扭曲主干 + 残枝
  function deadTreeW(seed) {
    const R = new Rand(seed), tr = [];
    const h = 4.4, lean = R.r(-0.5, 0.5), top = [lean, h, R.r(-0.3, 0.3)];
    tr.push(tube([[0, -0.4, 0], [lean * 0.4, h * 0.25, 0.1], [-lean * 0.3, h * 0.6, -0.1], top], 0.26, 10, 8, (t) => 1.45 - t * 1.05));
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + R.r(-0.3, 0.3), y0 = h * R.r(0.35, 0.85), d = R.r(0.9, 1.9), by = y0 + R.r(0.5, 1.3);
      tr.push(tube([[0, y0, 0], [Math.cos(a) * d * 0.5, (y0 + by) * 0.5, Math.sin(a) * d * 0.5], [Math.cos(a + 0.4) * d, by, Math.sin(a + 0.4) * d]], 0.085, 5, 5, (t) => 1.1 - t * 0.9));
    }
    return [U.mergeGeometries(tr.map(woodGeometry)), null];
  }
  function birchBarkMat() {
    let map = null;
    try {
      if (typeof document !== 'undefined') {
        const c = document.createElement('canvas'); c.width = 64; c.height = 128;
        const x = c.getContext('2d');
        x.fillStyle = '#e7e1d4'; x.fillRect(0, 0, 64, 128);
        const R = new Rand(77);
        for (let i = 0; i < 46; i++) {
          const py = R.r(0, 128), pw = R.r(5, 24), ph = R.r(1, 3.5);
          x.fillStyle = i % 5 === 0 ? 'rgba(90,78,64,0.55)' : 'rgba(40,36,32,0.72)';
          x.fillRect(R.r(0, 64), py, pw, ph);
        }
        for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(70,62,52,0.4)'; x.fillRect(R.r(0, 60), R.r(0, 126), R.r(6, 16), R.r(4, 9)); }
        map = new T.CanvasTexture(c); map.wrapS = map.wrapT = T.RepeatWrapping; map.colorSpace = T.SRGBColorSpace;
      }
    } catch (e) {}
    return new T.MeshStandardMaterial({ map: map, color: map ? 0xffffff : 0xd9d2c2, roughness: 0.82, metalness: 0 });
  }
  // --------------------------------------------------------------------
  // 3. 树模板材质 + 实例网格
  // --------------------------------------------------------------------
  const TPL = [];
  const leafMatW = (map, color, at) => {
    const m = new T.MeshStandardMaterial({ map: map, color: color, vertexColors: true, alphaTest: at == null ? 0.42 : at, side: T.DoubleSide, roughness: 0.84, metalness: 0 });
    m.shadowSide = T.DoubleSide;
    return m;
  };
  const matLeaf = leafMatW(leafTexture('leaf'), 0x9ec9a2);
  const matSakura = leafMatW(leafTexture('sakura'), 0xffd6df);
  const matSakuraW = leafMatW(leafTexture('sakura'), 0xfff3f0);
  const matPine = leafMatW(leafTexture('pine'), 0x7ab3a6);
  const matBamboo = leafMatW(sprayTexture('cane'), 0xa3cfb0, 0.27);
  const matBark = barkMaterial();
  const matBirchBark = birchBarkMat();
  const matStem = new T.MeshStandardMaterial({ color: 0x6f9962, roughness: 0.6, metalness: 0 });
  // —— 第二阶段扩展树种（枫 / 白桦 / 柏 / 柳 / 梅 / 银杏 / 杉 / 枯木 / 桂 / 白樱 / 霜松）——
  const matMaple = leafMatW(leafTexture('sakura'), 0xd9502e);
  const matBirch = leafMatW(leafTexture('leaf'), 0xc4d68e);
  const matWillow = leafMatW(leafTexture('leaf'), 0xa8cf8c);
  const matPlum = leafMatW(leafTexture('sakura'), 0xe86884);
  const matGinkgo = leafMatW(leafTexture('sakura'), 0xf2c24e);
  const matOsmanthus = leafMatW(leafTexture('leaf'), 0x7fa562);
  const matCypress = leafMatW(leafTexture('pine'), 0x4f7f63);
  const matFir = leafMatW(leafTexture('pine'), 0x5c8a72);
  const matFrost = leafMatW(leafTexture('pine'), 0xc6dad8);
  (function () {
    const add = (pair, lm, tm) => TPL.push({ trunkGeo: pair[0], leafGeo: pair[1], leafMat: lm, trunkMat: tm });
    add(canopyTreeW(3, { blobs: 6, h: 5.6, spread: 1.9, cards: 22 }), matLeaf, matBark);             // 0 乔木·高冠
    add(canopyTreeW(14, { blobs: 5, h: 4.4, spread: 2.5, size: 1.9, cards: 24 }), matLeaf, matBark);  // 1 乔木·圆冠
    add(canopyTreeW(21, { blobs: 6, h: 4.9, spread: 2.3, size: 1.7, cards: 22 }), matSakura, matBark);// 2 樱
    add(canopyTreeW(34, { blobs: 5, h: 4.6, spread: 2.0, size: 1.6, cards: 20 }), matSakuraW, matBark);// 3 白樱
    add(pineTreeW(5), matPine, matBark);                                                              // 4 迎客松
    add(bambooClumpW(9), matBamboo, matStem);                                                         // 5 竹丛
    add(pineTreeW(11), matFrost, matBark);                                                            // 6 霜松
    add(canopyTreeW(41, { blobs: 6, h: 5.2, spread: 2.4, size: 1.9, cards: 26 }), matMaple, matBark); // 7 枫
    add(canopyTreeW(52, { blobs: 5, h: 6.4, spread: 1.4, size: 1.5, cards: 20, trunk: 0.22 }), matBirch, matBirchBark); // 8 白桦
    add(spireTreeW(61, { h: 6.6, r: 1.05, tiers: 9, cards: 9 }), matCypress, matBark);                // 9 塔柏
    add(weepingTreeW(71), matWillow, matBark);                                                        // 10 垂柳
    add(plumTreeW(81), matPlum, matBark);                                                             // 11 梅
    add(canopyTreeW(91, { blobs: 5, h: 5.4, spread: 2.1, size: 1.75, cards: 24 }), matGinkgo, matBark);// 12 银杏
    add(spireTreeW(101, { h: 7.4, r: 1.9, tiers: 8, cards: 12 }), matFir, matBark);                   // 13 云杉
    add(deadTreeW(111), matBark, matBark);                                                            // 14 枯木
    add(canopyTreeW(121, { blobs: 5, h: 3.6, spread: 1.45, size: 1.35, cards: 30 }), matOsmanthus, matBark); // 15 桂
  })();
  // --------------------------------------------------------------------
  // 3.1 草丛 / 芦苇 / 花卉（野外生态层：共享几何 + 实例化）
  // --------------------------------------------------------------------
  const geoGrass = sprayMesh(false);
  const geoReed = sprayMesh(true);
  const matGrass = new T.MeshStandardMaterial({ map: sprayTexture('grass'), color: 0xffffff, vertexColors: true, alphaTest: 0.2, side: T.DoubleSide, roughness: 0.9, metalness: 0 });
  matGrass.shadowSide = T.DoubleSide;
  const matReed = new T.MeshStandardMaterial({ map: sprayTexture('reed'), color: 0xffffff, vertexColors: true, alphaTest: 0.24, side: T.DoubleSide, roughness: 0.88, metalness: 0 });
  matReed.shadowSide = T.DoubleSide;
  // 花卉：11 种花型 × 配色 = 12 套几何（雏菊/郁金香/绣球/铃兰/虞美人/薰衣草/向日葵/鸢尾/菊花/三色堇/风铃草/白雏菊）
  function flowerGeoW(hue, style) {
    style = style || 0;
    const R = new Rand(383 + style * 131), p = [], col = [], nor = [], idx = [];
    const C = (h) => new T.Color(h);
    const stemC = C(0x648545), leafC = C(0x7ba24a), leafC2 = C(0xaace66);
    const petal = C(hue), edge = petal.clone().lerp(C(0xfff2df), 0.6), pollen = C(0xffbb46).multiplyScalar(1.7), dark = C(0x6b4a2a), white = C(0xfffbf3);
    const vert = (x, y, z, c, a, tilt = 0.5) => {
      const i = p.length / 3;
      p.push(x, y, z); col.push(c.r, c.g, c.b);
      nor.push(Math.cos(a) * tilt, Math.sqrt(1 - tilt * tilt), Math.sin(a) * tilt);
      return i;
    };
    const stem = (x, z, h) => {
      const r = 0.013;
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094, a2 = (k + 1) * 2.094;
        const b0 = vert(x + Math.cos(a) * r, -0.085, z + Math.sin(a) * r, stemC, a);
        const b1 = vert(x + Math.cos(a2) * r, -0.085, z + Math.sin(a2) * r, stemC, a2);
        const t0 = vert(x + Math.cos(a) * r * 0.6, h, z + Math.sin(a) * r * 0.6, stemC, a);
        const t1 = vert(x + Math.cos(a2) * r * 0.6, h, z + Math.sin(a2) * r * 0.6, stemC, a2);
        idx.push(b0, b1, t0, b1, t1, t0);
      }
    };
    const blade = (x, y, z, a, len, wd) => {
      const c = Math.cos(a), s = Math.sin(a);
      const i0 = vert(x, y, z, leafC, a, 0.7);
      const i1 = vert(x + c * len * 0.5 - s * wd, y + len * 0.35, z + s * len * 0.5 + c * wd, leafC2, a, 0.5);
      const i2 = vert(x + c * len * 0.5 + s * wd, y + len * 0.35, z + s * len * 0.5 - c * wd, leafC2, a, 0.5);
      const i3 = vert(x + c * len, y + len * 0.55, z + s * len, leafC, a, 0.4);
      idx.push(i0, i1, i2, i1, i3, i2);
    };
    const petalQuad = (x, y, z, a, up, out, w, cu, tipC) => {
      const c = Math.cos(a), s = Math.sin(a);
      const i0 = vert(x, y, z, cu, a, 0.25);
      const i1 = vert(x + c * out * 0.45 - s * w, y + up * 0.5, z + s * out * 0.45 + c * w, cu, a, 0.3);
      const i2 = vert(x + c * out * 0.45 + s * w, y + up * 0.5, z + s * out * 0.45 - c * w, cu, a, 0.3);
      const i3 = vert(x + c * out, y + up, z + s * out, tipC || edge, a, 0.5);
      idx.push(i0, i1, i2, i1, i3, i2);
    };
    const ring = (x, y, z, n, out, up, w, cu, tipC, ph) => {
      for (let j = 0; j < n; j++) petalQuad(x, y, z, (ph || 0) + j * TAU / n, up, out, w, cu, tipC);
    };
    const dot = (x, y, z, r, c) => {
      for (let j = 0; j < 4; j++) petalQuad(x, y, z, j * 1.571, r * 0.4, r, r * 0.5, c, c);
    };
    const bell = (x, y, z, r, len, c, c2) => {
      for (let k = 0; k < 5; k++) {
        const a = k * TAU / 5, a2 = (k + 1) * TAU / 5;
        const t0 = vert(x, y, z, c, a, 0.3);
        const b0 = vert(x + Math.cos(a) * r, y - len, z + Math.sin(a) * r, c2, a, 0.55);
        const b1 = vert(x + Math.cos(a2) * r, y - len, z + Math.sin(a2) * r, c2, a2, 0.55);
        idx.push(t0, b0, b1);
      }
    };
    if (style === 0 || style === 11) { // 雏菊 / 白雏菊
      for (let i = 0; i < 3; i++) {
        const a = i * 2.4, x = Math.sin(a) * 0.24, z = Math.cos(a) * 0.24, h = R.r(0.3, 0.55);
        stem(x, z, h); blade(x, 0.06, z, a + 1.2, 0.2, 0.055);
        ring(x, h, z, 6, 0.135, 0.025, 0.05, petal, edge, a);
        dot(x, h + 0.015, z, 0.05, pollen);
      }
    } else if (style === 1) { // 郁金香杯
      for (let i = 0; i < 2; i++) {
        const a = i * 2.5, x = Math.sin(a) * 0.2, z = Math.cos(a) * 0.2, h = R.r(0.42, 0.6);
        stem(x, z, h); blade(x, 0.05, z, a, 0.26, 0.07); blade(x, 0.03, z, a + 2.6, 0.22, 0.065);
        ring(x, h - 0.02, z, 5, 0.058, 0.16, 0.052, petal, edge, a);
        ring(x, h + 0.01, z, 3, 0.032, 0.17, 0.045, edge, white, a + 0.5);
      }
    } else if (style === 2) { // 绣球球簇
      for (let i = 0; i < 2; i++) {
        const a = i * 2.6, x = Math.sin(a) * 0.22, z = Math.cos(a) * 0.22, h = R.r(0.52, 0.72);
        stem(x, z, h); blade(x, 0.06, z, a + 0.4, 0.28, 0.09); blade(x, 0.05, z, a + 2.9, 0.26, 0.085);
        for (let k = 0; k < 14; k++) {
          const u = R.r(-1, 1), th = R.r(0, TAU), qq = Math.sqrt(1 - u * u), rr = 0.13;
          petalQuad(x + Math.cos(th) * qq * rr, h + 0.02 + u * rr * 0.9, z + Math.sin(th) * qq * rr, th, 0.022, 0.085, 0.05, k % 3 ? petal : edge, k % 3 ? edge : white);
        }
      }
    } else if (style === 3) { // 铃兰垂铃
      for (let i = 0; i < 2; i++) {
        const a = i * 2.7, x = Math.sin(a) * 0.2, z = Math.cos(a) * 0.2, h = R.r(0.46, 0.6);
        stem(x, z, h); blade(x, 0.04, z, a, 0.32, 0.075); blade(x, 0.04, z, a + 2.8, 0.3, 0.07);
        for (let j = 0; j < 5; j++) {
          const yy = 0.24 + j * 0.075, ang = a + j * 2.1, ox = Math.cos(ang) * 0.06, oz = Math.sin(ang) * 0.06;
          bell(x + ox, yy, z + oz, 0.036, 0.07, white, edge);
        }
      }
    } else if (style === 4) { // 虞美人 4 宽瓣
      for (let i = 0; i < 2; i++) {
        const a = i * 2.4, x = Math.sin(a) * 0.22, z = Math.cos(a) * 0.22, h = R.r(0.42, 0.58);
        stem(x, z, h); blade(x, 0.04, z, a, 0.2, 0.06);
        ring(x, h, z, 4, 0.17, 0.035, 0.1, petal, edge, a);
        dot(x, h + 0.025, z, 0.07, dark);
      }
    } else if (style === 5) { // 薰衣草穗
      for (let i = 0; i < 5; i++) {
        const a = i * 1.36 + R.r(-0.2, 0.2), x = Math.sin(a) * 0.2, z = Math.cos(a) * 0.2, h = R.r(0.52, 0.72);
        stem(x, z, h); blade(x, 0.04, z, a, 0.18, 0.045);
        for (let j = 0; j < 10; j++) {
          const yy = h * 0.58 + j * 0.042, aa = a + j * 1.57;
          petalQuad(x + R.r(-0.02, 0.02), yy, z + R.r(-0.02, 0.02), aa, 0.045, 0.05, 0.04, j % 2 ? petal : edge, edge);
        }
      }
    } else if (style === 6) { // 向日葵
      for (let i = 0; i < 2; i++) {
        const a = i * 2.6, x = Math.sin(a) * 0.24, z = Math.cos(a) * 0.24, h = R.r(0.62, 0.82);
        stem(x, z, h); blade(x, 0.12, z, a, 0.28, 0.1); blade(x, 0.18, z, a + 2.5, 0.25, 0.09);
        ring(x, h, z, 14, 0.14, 0.02, 0.036, petal, edge, a);
        dot(x, h + 0.03, z, 0.09, dark);
        dot(x, h + 0.045, z, 0.055, pollen);
      }
    } else if (style === 7) { // 鸢尾
      for (let i = 0; i < 2; i++) {
        const a = i * 2.5, x = Math.sin(a) * 0.2, z = Math.cos(a) * 0.2, h = R.r(0.5, 0.68);
        stem(x, z, h); blade(x, 0.05, z, a, 0.36, 0.045); blade(x, 0.04, z, a + 2.6, 0.32, 0.045);
        ring(x, h, z, 3, 0.045, 0.18, 0.055, petal, edge, a);
        ring(x, h, z, 3, 0.14, -0.03, 0.05, edge, petal, a + 0.5);
      }
    } else if (style === 8) { // 菊花
      for (let i = 0; i < 2; i++) {
        const a = i * 2.4, x = Math.sin(a) * 0.22, z = Math.cos(a) * 0.22, h = R.r(0.36, 0.5);
        stem(x, z, h); blade(x, 0.04, z, a, 0.22, 0.08);
        ring(x, h, z, 16, 0.1, 0.04, 0.024, petal, edge, a);
        ring(x, h + 0.015, z, 10, 0.06, 0.065, 0.02, edge, white, a + 0.3);
        dot(x, h + 0.05, z, 0.035, pollen);
      }
    } else if (style === 9) { // 三色堇
      for (let i = 0; i < 3; i++) {
        const a = i * 2.2, x = Math.sin(a) * 0.25, z = Math.cos(a) * 0.25, h = R.r(0.16, 0.26);
        stem(x, z, h);
        ring(x, h, z, 5, 0.085, 0.02, 0.06, petal, edge, a);
        ring(x, h + 0.005, z, 3, 0.05, 0.02, 0.04, edge, white, a + 0.4);
        dot(x, h + 0.02, z, 0.03, pollen);
      }
    } else { // 10 风铃草
      for (let i = 0; i < 2; i++) {
        const a = i * 2.7, x = Math.sin(a) * 0.2, z = Math.cos(a) * 0.2, h = R.r(0.48, 0.66);
        stem(x, z, h); blade(x, 0.05, z, a, 0.26, 0.06);
        for (let j = 0; j < 4; j++) {
          const yy = 0.28 + j * 0.09, ang = a + j * 1.6, ox = Math.cos(ang) * 0.055, oz = Math.sin(ang) * 0.055;
          bell(x + ox, yy, z + oz, 0.055, 0.1, petal, edge);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
  const FLOWER_GEO = [
    flowerGeoW(0xff93b8, 0), flowerGeoW(0xffd45c, 1), flowerGeoW(0xb497ff, 2), flowerGeoW(0xf6f1e4, 3),
    flowerGeoW(0xff5a4d, 4), flowerGeoW(0x9a7be0, 5), flowerGeoW(0xffc93c, 6), flowerGeoW(0x8f6fe8, 7),
    flowerGeoW(0xffe08a, 8), flowerGeoW(0xe078ff, 9), flowerGeoW(0x6fa8ff, 10), flowerGeoW(0xfaf7ee, 11),
  ];
  const matFlower = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, side: T.DoubleSide });
  // —— 地被 / 藤蔓 / 苔藓 / 蘑菇 / 枯木 ——
  const matVC = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  function xformGeo(g, color, x, y, z, sx, sy, sz, rx, ry, rz) {
    const gg = g.index ? g.toNonIndexed() : g.clone();
    gg.deleteAttribute('color');
    const c = new T.Color(color), n = gg.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    gg.setAttribute('color', new T.Float32BufferAttribute(arr, 3));
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0));
    gg.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0), q, new T.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz)));
    return gg;
  }
  const SPH = (r, w, h) => new T.SphereGeometry(r, w || 8, h || 6);
  const CYL = (rt, rb, h, seg) => new T.CylinderGeometry(rt, rb, h, seg || 6);
  const CONE = (r, h, seg) => new T.ConeGeometry(r, h, seg || 6);
  const BOXG = (w, h, d) => new T.BoxGeometry(w, h, d);
  const mergeVC = (list) => { const g = U.mergeGeometries(list, false); g.computeBoundingSphere(); return g; };
  const planeGeo = (w, h) => { const g = new T.PlaneGeometry(w, h, 1, 2); g.translate(0, h / 2, 0); return g; };
  // 藤蔓：两片交叉竖卡
  const geoVine = (function () {
    const a = planeGeo(1.2, 2.1), b = planeGeo(1.2, 2.1); b.rotateY(Math.PI / 2);
    return U.mergeGeometries([a, b], false);
  })();
  const cardMatW = (map, color, at) => {
    const m = new T.MeshStandardMaterial({ map: map, color: color, alphaTest: at == null ? 0.4 : at, side: T.DoubleSide, roughness: 0.86, metalness: 0 });
    m.shadowSide = T.DoubleSide;
    return m;
  };
  const matVine = cardMatW(leafTexture('leaf'), 0x64906a, 0.34);
  // 地被：三片斜展叶卡
  const geoCover = (function () {
    const list = [];
    for (let i = 0; i < 3; i++) { const g = planeGeo(0.72, 0.5); g.rotateX(-0.95); g.rotateY(i * 2.094); g.translate(0, 0.02, 0); list.push(g); }
    return U.mergeGeometries(list, false);
  })();
  const matCover = cardMatW(leafTexture('leaf'), 0x8ebc6c, 0.34);
  // 苔藓：贴地圆片
  const geoMoss = (function () {
    const g = new T.CircleGeometry(0.72, 9); g.rotateX(-Math.PI / 2); g.translate(0, 0.035, 0); return g;
  })();
  const matMoss = new T.MeshStandardMaterial({ map: leafTexture('leaf'), color: 0x5c8a54, alphaTest: 0.25, side: T.DoubleSide, roughness: 0.95, metalness: 0 });
  // 蘑菇：红伞白点 / 褐伞
  function mushroomGeo(cap) {
    const list = [
      xformGeo(CYL(0.035, 0.052, 0.19, 6), 0xf0e8d6, 0, 0.095, 0),
      xformGeo(SPH(0.155, 9, 5), cap, 0, 0.185, 0, 1, 0.62, 1),
    ];
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.3, d = i === 0 ? 0 : 0.075;
      list.push(xformGeo(SPH(0.024, 5, 4), 0xfff6e8, Math.cos(a) * d, 0.27 + (i ? 0.0 : 0.035), Math.sin(a) * d, 1, 0.6, 1));
    }
    return mergeVC(list);
  }
  const GEO_MUSH = [mushroomGeo(0xb83a2a), mushroomGeo(0x9c6a3c), mushroomGeo(0xd9c7a0)];
  // 枯木倒木
  const geoLog = (function () {
    const a = new T.CylinderGeometry(0.13, 0.19, 1.8, 7); a.rotateZ(Math.PI / 2); a.translate(0, 0.17, 0);
    const b = new T.CylinderGeometry(0.055, 0.085, 0.85, 5); b.rotateZ(-0.95); b.rotateY(0.5); b.translate(0.5, 0.4, 0.1);
    const c = new T.CylinderGeometry(0.09, 0.12, 0.45, 6); c.rotateX(1.3); c.translate(-0.6, 0.2, 0.25);
    return U.mergeGeometries([a, b, c], false);
  })();
  // --------------------------------------------------------------------
  // 3.3 动物 / 鸟 / 鱼 低模几何（共享几何 + 实例化；顶点色烘焙，材质共享）
  // --------------------------------------------------------------------
  function mkAnimal(spec) {
    const mk = (parts) => mergeVC(parts);
    const body = mk(spec.body || []), head = mk(spec.head || []), legs = mk(spec.legs || []);
    return { body: body, head: head, legs: legs, headPivot: spec.headPivot || [0, 1, 0], legPivot: spec.legPivot || [0, 1, 0] };
  }
  const P = xformGeo;
  const ANIMAL = {};
  ANIMAL.deer = mkAnimal({
    headPivot: [0, 1.5, 0.64], legPivot: [0, 1.02, 0],
    body: [
      P(SPH(0.44), 0xa8754a, 0, 1.06, 0, 0.8, 0.94, 1.9),
      P(SPH(0.3), 0xe6d2b0, 0, 0.94, 0.28, 0.72, 0.82, 1.15),
      P(SPH(0.24), 0xf0e3c8, 0, 1.14, -0.64, 0.82, 0.92, 0.82),
      P(SPH(0.07), 0xf2e6cf, 0.31, 1.18, -0.3, 0.5, 0.7, 1.1), P(SPH(0.07), 0xf2e6cf, -0.31, 1.18, -0.3, 0.5, 0.7, 1.1),
      P(SPH(0.06), 0xf2e6cf, 0.3, 1.2, 0.12, 0.5, 0.7, 1.0), P(SPH(0.06), 0xf2e6cf, -0.3, 1.2, 0.12, 0.5, 0.7, 1.0),
      P(SPH(0.07), 0xf2e6cf, 0.3, 1.12, -0.52, 0.5, 0.7, 1.0), P(SPH(0.07), 0xf2e6cf, -0.3, 1.12, -0.52, 0.5, 0.7, 1.0),
      P(CONE(0.09, 0.28, 6), 0xf0e3c8, 0, 1.24, -0.86, 1, 1, 1, -1.15, 0, 0),
    ],
    head: [
      P(CYL(0.14, 0.2, 0.68, 7), 0xa8754a, 0, 0.14, 0.12, 1, 1, 1, -0.55, 0, 0),
      P(SPH(0.2), 0xa8754a, 0, 0.48, 0.34, 0.86, 0.9, 1.25),
      P(SPH(0.13), 0xe6d2b0, 0, 0.38, 0.57, 0.86, 0.82, 1.3),
      P(SPH(0.055), 0x2a2420, 0, 0.39, 0.71),
      P(CONE(0.07, 0.24, 5), 0xa8754a, 0.15, 0.66, 0.24, 1, 1, 1, 0.35, 0, -0.55),
      P(CONE(0.07, 0.24, 5), 0xa8754a, -0.15, 0.66, 0.24, 1, 1, 1, 0.35, 0, 0.55),
      P(BOXG(0.035, 0.36, 0.035), 0xcdbb9a, 0.1, 0.84, 0.25, 1, 1, 1, 0.2, 0, -0.35),
      P(BOXG(0.035, 0.36, 0.035), 0xcdbb9a, -0.1, 0.84, 0.25, 1, 1, 1, 0.2, 0, 0.35),
      P(BOXG(0.03, 0.22, 0.03), 0xcdbb9a, 0.19, 0.94, 0.24, 1, 1, 1, 0.2, 0, -0.9),
      P(BOXG(0.03, 0.22, 0.03), 0xcdbb9a, -0.19, 0.94, 0.24, 1, 1, 1, 0.2, 0, 0.9),
    ],
    legs: (function () {
      const L = [];
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        const hx = sx * 0.22, hz = sz * 0.44;
        L.push(P(CYL(0.075, 0.055, 0.56, 6), 0x8a5f3a, hx, -0.27, hz));
        L.push(P(CYL(0.052, 0.038, 0.5, 6), 0x8a5f3a, hx, -0.77, hz));
        L.push(P(SPH(0.06), 0x2a2420, hx, -1.0, hz, 1, 0.7, 1.2));
      }
      return L;
    })(),
  });
  ANIMAL.rabbit = mkAnimal({
    headPivot: [0, 0.36, 0.18], legPivot: [0, 0.18, 0],
    body: [
      P(SPH(0.2), 0xcbb89a, 0, 0.3, 0, 0.86, 1.0, 1.36),
      P(SPH(0.13), 0xf0e6d2, 0, 0.25, 0.12, 0.8, 0.75, 1.1),
      P(SPH(0.075), 0xfff6ea, 0, 0.34, -0.27),
    ],
    head: [
      P(SPH(0.135), 0xcbb89a, 0, 0.08, 0.08, 0.95, 0.95, 1.08),
      P(SPH(0.08), 0xf0e6d2, 0, 0.055, 0.2, 0.9, 0.8, 1.0),
      P(SPH(0.03), 0x60352a, 0, 0.075, 0.27),
      P(CONE(0.045, 0.26, 5), 0xcbb89a, 0.06, 0.3, 0.03, 1, 1, 1, -0.12, 0, -0.16),
      P(CONE(0.045, 0.26, 5), 0xcbb89a, -0.06, 0.3, 0.03, 1, 1, 1, -0.12, 0, 0.16),
      P(CONE(0.026, 0.2, 5), 0xf2b8c0, 0.062, 0.29, 0.055, 1, 1, 1, -0.12, 0, -0.16),
      P(CONE(0.026, 0.2, 5), 0xf2b8c0, -0.062, 0.29, 0.055, 1, 1, 1, -0.12, 0, 0.16),
      P(SPH(0.022), 0x1e1a18, 0.1, 0.12, 0.14), P(SPH(0.022), 0x1e1a18, -0.1, 0.12, 0.14),
    ],
    legs: (function () {
      const L = [];
      for (const sx of [1, -1]) for (const sz of [1, -1]) L.push(P(SPH(0.06), 0xcbb89a, sx * 0.115, -0.12, sz * 0.17, 0.8, 0.55, 1.75));
      return L;
    })(),
  });
  ANIMAL.fox = mkAnimal({
    headPivot: [0, 0.62, 0.42], legPivot: [0, 0.46, 0],
    body: [
      P(SPH(0.24), 0xd8742c, 0, 0.56, 0, 0.84, 0.96, 2.05),
      P(SPH(0.16), 0xf4ead8, 0, 0.5, 0.26, 0.8, 0.85, 1.2),
      P(CONE(0.14, 0.64, 7), 0xd8742c, 0, 0.64, -0.72, 1, 1, 1, 1.15, 0, 0),
      P(SPH(0.085), 0xfff6ea, 0, 0.8, -1.0),
    ],
    head: [
      P(SPH(0.15), 0xd8742c, 0, 0.06, 0.1, 0.96, 0.92, 1.08),
      P(CONE(0.085, 0.28, 6), 0xd8742c, 0, 0.0, 0.28, 1, 1, 1, Math.PI / 2, 0, 0),
      P(SPH(0.12), 0xf4ead8, 0.08, -0.02, 0.18, 0.7, 0.7, 0.9), P(SPH(0.12), 0xf4ead8, -0.08, -0.02, 0.18, 0.7, 0.7, 0.9),
      P(SPH(0.035), 0x1e1a18, 0, 0.01, 0.43),
      P(CONE(0.06, 0.18, 5), 0x8a4a20, 0.09, 0.22, 0.05, 1, 1, 1, 0, 0, -0.2),
      P(CONE(0.06, 0.18, 5), 0x8a4a20, -0.09, 0.22, 0.05, 1, 1, 1, 0, 0, 0.2),
      P(SPH(0.024), 0x1e1a18, 0.09, 0.11, 0.2), P(SPH(0.024), 0x1e1a18, -0.09, 0.11, 0.2),
    ],
    legs: (function () {
      const L = [];
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        L.push(P(CYL(0.045, 0.032, 0.46, 6), 0x4a3024, sx * 0.13, -0.21, sz * 0.28));
        L.push(P(SPH(0.05), 0x2a2420, sx * 0.13, -0.44, sz * 0.28, 1, 0.6, 1.2));
      }
      return L;
    })(),
  });
  ANIMAL.boar = mkAnimal({
    headPivot: [0, 0.82, 0.68], legPivot: [0, 0.68, 0],
    body: [
      P(SPH(0.4), 0x4c3d34, 0, 0.8, 0, 0.86, 1.0, 1.9),
      P(SPH(0.28), 0x5a4a40, 0, 0.96, 0.28, 0.8, 0.7, 1.1),
      P(BOXG(0.05, 0.14, 0.9), 0x2e2620, 0, 1.22, -0.05),
      P(CONE(0.06, 0.26, 5), 0x3a2f28, 0, 1.1, -0.82, 1, 1, 1, -1.1, 0, 0),
    ],
    head: [
      P(SPH(0.26), 0x4c3d34, 0, 0.04, 0.16, 0.9, 0.92, 1.12),
      P(CYL(0.085, 0.12, 0.24, 7), 0x7a6252, 0, -0.04, 0.4, 1, 1, 1, Math.PI / 2, 0, 0),
      P(SPH(0.045), 0x2a2420, 0, -0.02, 0.52),
      P(CONE(0.03, 0.16, 5), 0xf0e6d0, 0.09, -0.03, 0.4, 1, 1, 1, -0.7, 0, -0.25),
      P(CONE(0.03, 0.16, 5), 0xf0e6d0, -0.09, -0.03, 0.4, 1, 1, 1, -0.7, 0, 0.25),
      P(CONE(0.07, 0.15, 5), 0x3a2f28, 0.15, 0.22, 0.08, 1, 1, 1, 0, 0, -0.5),
      P(CONE(0.07, 0.15, 5), 0x3a2f28, -0.15, 0.22, 0.08, 1, 1, 1, 0, 0, 0.5),
      P(SPH(0.025), 0x1a1614, 0.13, 0.12, 0.28), P(SPH(0.025), 0x1a1614, -0.13, 0.12, 0.28),
    ],
    legs: (function () {
      const L = [];
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        L.push(P(CYL(0.075, 0.05, 0.52, 6), 0x3e322b, sx * 0.2, -0.24, sz * 0.38));
        L.push(P(SPH(0.06), 0x1e1a18, sx * 0.2, -0.5, sz * 0.38, 1, 0.6, 1.2));
      }
      return L;
    })(),
  });
  ANIMAL.squirrel = mkAnimal({
    headPivot: [0, 0.25, 0.12], legPivot: [0, 0.12, 0],
    body: [
      P(SPH(0.13), 0xb4663a, 0, 0.19, 0, 0.86, 1.0, 1.5),
      P(SPH(0.085), 0xf0dfc2, 0, 0.15, 0.07, 0.8, 0.8, 1.0),
      P(SPH(0.11), 0x8a4c2a, 0, 0.36, -0.26, 0.8, 1.15, 1.0),
      P(SPH(0.1), 0x8a4c2a, 0, 0.5, -0.36, 0.8, 1.2, 1.1),
      P(SPH(0.075), 0x9c5a32, 0, 0.6, -0.3, 0.8, 1.1, 1.0),
    ],
    head: [
      P(SPH(0.1), 0xb4663a, 0, 0.05, 0.06, 0.95, 0.95, 1.05),
      P(SPH(0.06), 0xf0dfc2, 0, 0.03, 0.14, 0.9, 0.8, 1.0),
      P(CONE(0.035, 0.1, 5), 0x8a4c2a, 0.05, 0.14, 0.02, 1, 1, 1, 0, 0, -0.25),
      P(CONE(0.035, 0.1, 5), 0x8a4c2a, -0.05, 0.14, 0.02, 1, 1, 1, 0, 0, 0.25),
      P(SPH(0.02), 0x1e1a18, 0.075, 0.075, 0.1), P(SPH(0.02), 0x1e1a18, -0.075, 0.075, 0.1),
    ],
    legs: (function () {
      const L = [];
      for (const sx of [1, -1]) for (const sz of [1, -1]) L.push(P(CYL(0.028, 0.022, 0.13, 5), 0x8a4c2a, sx * 0.085, -0.08, sz * 0.1));
      return L;
    })(),
  });
  ANIMAL.goat = mkAnimal({
    headPivot: [0, 0.92, 0.44], legPivot: [0, 0.7, 0],
    body: [
      P(SPH(0.33), 0xd6cdbb, 0, 0.74, 0, 0.84, 0.98, 1.9),
      P(SPH(0.21), 0xefe8da, 0, 0.66, 0.22, 0.82, 0.85, 1.1),
      P(CONE(0.075, 0.24, 5), 0xd6cdbb, 0, 0.9, -0.62, 1, 1, 1, -1.15, 0, 0),
    ],
    head: [
      P(CYL(0.1, 0.15, 0.42, 6), 0xd6cdbb, 0, 0.1, 0.08, 1, 1, 1, -0.45, 0, 0),
      P(SPH(0.16), 0xd6cdbb, 0, 0.3, 0.22, 0.86, 0.92, 1.16),
      P(SPH(0.1), 0xefe8da, 0, 0.24, 0.38, 0.85, 0.8, 1.1),
      P(CONE(0.05, 0.16, 5), 0xefe8da, 0, 0.1, 0.36, 1, 1, 1, 0.35, 0, 0),
      P(CONE(0.045, 0.3, 5), 0x6a5a48, 0.075, 0.46, 0.14, 1, 1, 1, -0.5, 0, -0.35),
      P(CONE(0.045, 0.3, 5), 0x6a5a48, -0.075, 0.46, 0.14, 1, 1, 1, -0.5, 0, 0.35),
      P(CONE(0.06, 0.16, 5), 0xd6cdbb, 0.16, 0.36, 0.15, 1, 1, 1, 0, 0, -1.0),
      P(CONE(0.06, 0.16, 5), 0xd6cdbb, -0.16, 0.36, 0.15, 1, 1, 1, 0, 0, 1.0),
      P(SPH(0.024), 0x2a2420, 0.1, 0.33, 0.32), P(SPH(0.024), 0x2a2420, -0.1, 0.33, 0.32),
    ],
    legs: (function () {
      const L = [];
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        L.push(P(CYL(0.06, 0.042, 0.68, 6), 0xbdb3a0, sx * 0.17, -0.32, sz * 0.32));
        L.push(P(SPH(0.055), 0x3a332c, sx * 0.17, -0.68, sz * 0.32, 1, 0.6, 1.2));
      }
      return L;
    })(),
  });
  function mkHorse(bodyC, maneC, sockC) {
    return mkAnimal({
      headPivot: [0, 1.52, 0.7], legPivot: [0, 1.08, 0],
      body: [
        P(SPH(0.44), bodyC, 0, 1.2, 0, 0.82, 0.98, 2.0),
        P(SPH(0.3), bodyC, 0, 1.08, 0.34, 0.82, 0.9, 1.15),
        P(CONE(0.11, 0.72, 7), maneC, 0, 1.14, -1.02, 1, 1, 1, 0.6, 0, 0),
      ],
      head: [
        P(CYL(0.17, 0.24, 0.8, 7), bodyC, 0, 0.26, 0.14, 1, 1, 1, -0.55, 0, 0),
        P(SPH(0.21), bodyC, 0, 0.6, 0.46, 0.8, 0.9, 1.35),
        P(SPH(0.13), bodyC, 0, 0.52, 0.73, 0.86, 0.86, 1.25),
        P(SPH(0.05), 0x2a2420, 0, 0.53, 0.88),
        P(CONE(0.055, 0.18, 5), bodyC, 0.09, 0.8, 0.36, 1, 1, 1, 0, 0, -0.2),
        P(CONE(0.055, 0.18, 5), bodyC, -0.09, 0.8, 0.36, 1, 1, 1, 0, 0, 0.2),
        P(BOXG(0.07, 0.13, 0.62), maneC, 0, 0.52, 0.08, 1, 1, 1, -0.55, 0, 0),
        P(BOXG(0.06, 0.12, 0.24), maneC, 0, 0.74, 0.34, 1, 1, 1, -0.3, 0, 0),
        P(SPH(0.028), 0x1a1614, 0.12, 0.64, 0.56), P(SPH(0.028), 0x1a1614, -0.12, 0.64, 0.56),
      ],
      legs: (function () {
        const L = [];
        for (const sx of [1, -1]) for (const sz of [1, -1]) {
          const hx = sx * 0.24, hz = sz * 0.5;
          L.push(P(CYL(0.085, 0.06, 0.56, 6), bodyC, hx, -0.28, hz));
          L.push(P(CYL(0.062, 0.046, 0.54, 6), sockC || bodyC, hx, -0.82, hz));
          L.push(P(SPH(0.065), 0x241e1a, hx, -1.06, hz, 1, 0.65, 1.25));
        }
        return L;
      })(),
    });
  }
  ANIMAL.horse = mkHorse(0x8b5e3c, 0x3a2b20, 0x4a3226);
  ANIMAL.horseW = mkHorse(0xd9d2c6, 0x9a9388, 0xcfc8bb);
  ANIMAL.horseB = mkHorse(0x3e3833, 0x1e1a18, 0x2a2522);
  // 鸟：停枝/地面小鸟 + 天空飞鸟
  function mkBird(bc, belly, wing, beak) {
    return mergeVC([
      P(SPH(0.095, 7, 5), bc, 0, 0.1, 0, 1, 0.92, 1.5),
      P(SPH(0.07, 6, 5), belly, 0, 0.075, 0.04, 0.86, 0.8, 1.15),
      P(SPH(0.06, 6, 5), bc, 0, 0.17, 0.11, 1, 1, 1.05),
      P(CONE(0.022, 0.075, 5), beak, 0, 0.165, 0.19, 1, 1, 1, Math.PI / 2, 0, 0),
      P(BOXG(0.11, 0.018, 0.17), wing, 0.085, 0.115, 0, 1, 1, 1, 0, 0, -0.18),
      P(BOXG(0.11, 0.018, 0.17), wing, -0.085, 0.115, 0, 1, 1, 1, 0, 0, 0.18),
      P(BOXG(0.075, 0.02, 0.16), wing, 0, 0.11, -0.18, 1, 1, 1, 0.25, 0, 0),
      P(SPH(0.014, 4, 4), 0x141210, 0.045, 0.19, 0.15), P(SPH(0.014, 4, 4), 0x141210, -0.045, 0.19, 0.15),
    ]);
  }
  const BIRD_GEO = [
    mkBird(0x8a6a4a, 0xe6d7bd, 0x6b5038, 0xd9a23c), // 麻雀
    mkBird(0x4a78b8, 0xe8a04a, 0x355c92, 0x2a2a2a), // 蓝鸟
    mkBird(0x2a2c34, 0xf0f0ec, 0x1e2028, 0x1a1a1a), // 喜鹊
  ];
  const geoFlyBird = mergeVC([
    P(SPH(0.1, 6, 5), 0x2e3038, 0, 0, 0, 0.9, 0.7, 2.0),
    P(SPH(0.06, 5, 4), 0x2e3038, 0, 0.02, 0.19),
    P(CONE(0.025, 0.1, 4), 0xd9a23c, 0, 0.02, 0.27, 1, 1, 1, Math.PI / 2, 0, 0),
    P(BOXG(0.5, 0.02, 0.17), 0x333640, 0.28, 0.04, 0, 1, 1, 1, 0, 0, 0.12),
    P(BOXG(0.5, 0.02, 0.17), 0x333640, -0.28, 0.04, 0, 1, 1, 1, 0, 0, -0.12),
    P(BOXG(0.13, 0.02, 0.22), 0x2a2c34, 0, 0.01, -0.23, 1, 1, 1, 0.12, 0, 0),
  ]);
  const geoFish = mergeVC([
    P(SPH(0.1, 7, 5), 0xffffff, 0, 0, 0, 0.55, 0.8, 1.85),
    P(CONE(0.085, 0.18, 4), 0xffffff, 0, 0, -0.2, 0.35, 1, 1, -Math.PI / 2, 0, 0),
    P(CONE(0.055, 0.12, 4), 0xffffff, 0, 0.085, -0.01, 0.3, 1, 1, 0, 0, 0),
    P(SPH(0.02, 4, 4), 0x181818, 0.05, 0.025, 0.1), P(SPH(0.02, 4, 4), 0x181818, -0.05, 0.025, 0.1),
  ]);
  const matFish = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.2 });
  // 荷叶 / 荷花
  const geoPad = (function () { const g = new T.CircleGeometry(0.46, 12, 0.45, 5.4); g.rotateX(-Math.PI / 2); return g; })();
  const matPad = new T.MeshStandardMaterial({ color: 0x4f8a4a, roughness: 0.72, metalness: 0, side: T.DoubleSide });
  const geoWaterFlower = (function () {
    const parts = [{ geo: flowerGeoW(0xffd7e4, 7), y: 0.5 }];
    // 复用鸢尾花瓣造水面上挺的荷花：去掉茎秆部分，用缩放控制
    return flowerGeoW(0xffd7e4, 7);
  })();
  // --------------------------------------------------------------------
  // 3.2 分区生态配置：树种组合 / 密度 / 草丛花色 / 芦苇湿地倾向
  // --------------------------------------------------------------------
  // --------------------------------------------------------------------
  // 4. 布点：分区生态 + 聚落郊野 + 道路沿线 + 海面浮屿 + NPC 名录
  // --------------------------------------------------------------------
  const R0 = new Rand(20261223);
  const trees = [], grassPts = [], reedPts = [], flowerPts = FLOWER_GEO.map(() => []);
  const envPts = { rock: [], fern: [], shrub: [], stump: [] };
  const groundPts = { mushroom: [[], [], []], moss: [], log: [], cover: [], vine: [] };
  const animals = [], birds = [], fishSchools = [];
  const FISH_COL = [0xc7d3d8, 0xe08a3c, 0x5a8fb8, 0xd9c15a];
  const waterPts = { pad: [], lotus: [], wgrass: [] };
  const structures = [], islets = [], npcs = [], stations = [];
  const blockers = [];
  const blocked = (x, z, r) => {
    for (const b of blockers) {
      const dx = x - b[0], dz = z - b[1];
      if (dx * dx + dz * dz < (r + b[2]) * (r + b[2])) return true;
    }
    return false;
  };
  const groundOk = (x, z, minY) => {
    if (!isFinite(x) || !isFinite(z)) return null;
    try {
      if (!isLand(x, z)) return null;
      const h = H(x, z);
      return h > (minY == null ? 3.2 : minY) && h < 900 ? h : null;
    } catch (e) { return null; }
  };
  const groundFlat = (x, z, minY, span, maxDiff) => {
    const h = groundOk(x, z, minY);
    if (h == null) return null;
    let mn = h, mx = h;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU, v = H(x + Math.cos(a) * span, z + Math.sin(a) * span);
      if (!(v > minY)) return null;
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    return mx - mn > maxDiff ? null : h;
  };
  // 树种池：0 乔木·高冠 / 1 乔木·圆冠 / 2 樱 / 3 白樱 / 4 迎客松 / 5 竹丛 / 6 霜松 /
  //        7 枫 / 8 白桦 / 9 塔柏 / 10 垂柳 / 11 梅 / 12 银杏 / 13 云杉 / 14 枯木 / 15 桂
  const REGION_TPL = {
    north: [4, 8, 13, 6, 0, 9], west: [5, 4, 14, 7, 11, 9], grass: [1, 10, 12, 15, 8],
    south: [7, 5, 2, 15, 10, 11, 3], inner: [0, 7, 5, 2, 11, 10, 12, 3, 9], outer: [4, 10, 13, 8, 7, 9],
    fog: [6, 14, 8, 13, 4, 9],
  };
  function siteRadius(S) {
    if (S.name === '苍澜峡谷') return 640;
    if (S.name === '叠霄城') return 580;
    if (S.name === '枕霞谷') return 320;
    if (S.name === '织烟坊') return 240;
    if (S.port) return 150;
    const t = S.tier || 2;
    return t === 1 ? 148 : t === 2 ? 108 : 82;
  }
  // 与 game.js wbExpandSettlement 的建筑外圈半径保持一致（略留余量），
  // 生态与郊野装饰从这一圈之外开始，避免植被/石灯穿入新扩建的房屋。
  function expansionOuter(S) {
    const name = S.name, ty = S.type, tier = S.tier || 2;
    if (name === '苍澜峡谷' || name === '叠霄城' || name === '枕霞谷' || name === '织烟坊') return 0;
    if (ty === '遗迹' || ty === '山水') return 0;
    if (S.region === 'grass' || name === '卧毡谷') return 114;
    if (ty === '村落') return tier === 2 ? 128 : 108;
    if (ty === '宗门') return tier === 1 ? 172 : tier === 2 ? 150 : 132;
    if (ty === '港口') return 168;
    if (ty === '城镇') return tier === 1 ? 218 : tier === 2 ? 112 : 100;
    return 0;
  }
  const siteOuter = (S) => Math.max(siteRadius(S), expansionOuter(S));
  // 分区生态：树种组合 / 簇数量 / 乔木数 / 林下 / 草丛 / 花卉 / 湿地苇塘 / 草色与花色
  const BIOME = {
    north: { clusters: 56, trees: [4, 9], groves: [[4, 3], [8, 3], [13, 2], [6, 2]], env: { rock: 3, shrub: 4, fern: 1, stump: 1 }, grass: [6, 16], flowers: 1, reed: 0, grassCol: [0.78, 0.92, 0.86], flowerHues: [3, 10, 11, 2], coast: 34, mush: 3, log: 2, vine: 0.1 },
    west: { clusters: 34, trees: [2, 6], groves: [[5, 4], [14, 2], [11, 2]], env: { rock: 5, shrub: 2, fern: 1, stump: 1 }, grass: [3, 10], flowers: 1, reed: 0, grassCol: [0.95, 0.9, 0.62], flowerHues: [1, 4, 6, 9], coast: 0, mush: 1, log: 3, vine: 0.08 },
    grass: { clusters: 80, trees: [1, 4], groves: [[10, 3], [12, 3], [15, 2], [1, 1]], env: { rock: 2, shrub: 2, fern: 1, stump: 0 }, grass: [26, 46], flowers: [8, 16], reed: 0, grassCol: [0.92, 0.98, 0.62], flowerHues: [0, 1, 2, 4, 6, 9, 10, 11], coast: 0, mush: 1, log: 1, vine: 0.05 },
    south: { clusters: 64, trees: [5, 11], groves: [[7, 4], [5, 3], [2, 2], [11, 1]], env: { rock: 2, shrub: 4, fern: 6, stump: 1 }, grass: [14, 30], flowers: [4, 9], reed: 0.45, grassCol: [0.78, 1.02, 0.7], flowerHues: [0, 2, 4, 7, 8, 9], coast: 56, mush: 3, log: 2, vine: 0.3 },
    inner: { clusters: 58, trees: [5, 11], groves: [[7, 3], [5, 3], [2, 2], [11, 2], [12, 2]], env: { rock: 2, shrub: 4, fern: 6, stump: 1 }, grass: [16, 32], flowers: [5, 11], reed: 0.4, grassCol: [0.74, 1.02, 0.74], flowerHues: [0, 2, 3, 7, 8, 9, 10], coast: 76, mush: 4, log: 2, vine: 0.35 },
    outer: { clusters: 46, trees: [3, 8], groves: [[4, 3], [13, 2], [8, 2], [7, 2]], env: { rock: 4, shrub: 3, fern: 3, stump: 0 }, grass: [10, 22], flowers: [2, 6], reed: 0.6, grassCol: [0.8, 0.98, 0.8], flowerHues: [3, 5, 7, 10], coast: 130, mush: 2, log: 1, vine: 0.15 },
    fog: { clusters: 34, trees: [3, 8], groves: [[6, 3], [8, 2], [14, 2], [13, 1]], env: { rock: 3, shrub: 3, fern: 4, stump: 1 }, grass: [8, 18], flowers: [2, 5], reed: 0.3, grassCol: [0.68, 0.86, 0.82], flowerHues: [3, 5, 10, 11], coast: 64, mush: 4, log: 3, vine: 0.2 },
  };
  for (const k in BIOME) { BIOME[k].pool = REGION_TPL[k] || REGION_TPL.inner; }
  const biomeOf = (region) => BIOME[region] || BIOME.inner;
  const poolFor = (region) => biomeOf(region).pool;
  const ENV_KEYS = ['rock', 'shrub', 'fern', 'stump'];
  function envPick(w, R) {
    let sum = 0;
    for (const k of ENV_KEYS) sum += w[k] || 0;
    let v = R.r(0, sum);
    for (const k of ENV_KEYS) { v -= w[k] || 0; if (v <= 0) return k; }
    return 'shrub';
  }
  function addTree(x, z, tpl, s, minY) {
    const h = groundOk(x, z, minY == null ? 3.8 : minY);
    if (h == null) return false;
    trees.push({ tpl: tpl, x: x, y: h - 0.18, z: z, ry: R0.r(0, TAU), s: s || R0.r(0.82, 1.42) });
    return true;
  }
  function addPlant(kind, x, z, s, minY) {
    const h = groundOk(x, z, minY == null ? 3.3 : minY);
    if (h == null) return false;
    envPts[kind].push({ x: x, y: h - 0.04, z: z, ry: R0.r(0, TAU), s: s || R0.r(0.75, 1.35) });
    return true;
  }
  function addGrass(x, z, s, col, minY) {
    const h = groundOk(x, z, minY == null ? 3.45 : minY);
    if (h == null) return false;
    grassPts.push({ x: x, y: h - 0.05, z: z, ry: R0.r(0, TAU), s: s, c: col });
    return true;
  }
  function addFlower(hi, x, z, s, minY) {
    const h = groundOk(x, z, minY == null ? 3.45 : minY);
    if (h == null) return false;
    flowerPts[hi].push({ x: x, y: h - 0.04, z: z, ry: R0.r(0, TAU), s: s });
    return true;
  }
  function addReed(x, z, s, maxH) {
    const h = groundOk(x, z, 3.35);
    if (h == null || h > (maxH == null ? 11.5 : maxH)) return false;
    reedPts.push({ x: x, y: h - 0.1, z: z, ry: R0.r(0, TAU), s: s });
    return true;
  }
  function addGround(kind, x, z, s, minY) {
    const h = groundOk(x, z, minY == null ? 3.4 : minY);
    if (h == null) return false;
    if (kind === 'mushroom') groundPts.mushroom[Math.floor(R0.r(0, 3)) % 3].push({ x: x, y: h - 0.02, z: z, ry: R0.r(0, TAU), s: s || R0.r(0.7, 1.7) });
    else groundPts[kind].push({ x: x, y: h, z: z, ry: R0.r(0, TAU), s: s || R0.r(0.8, 1.4) });
    return true;
  }
  function addAnimal(sp, x, z, o) {
    o = o || {};
    const h = groundOk(x, z, 3.45);
    if (h == null) return null;
    const a = {
      sp: sp, x: x, y: h, z: z, yaw: R0.r(0, TAU), tx: x, tz: z,
      homeX: x, homeZ: z, homeR: o.homeR || 18, homeY: h,
      state: 0, timer: R0.r(0.8, 4.5), phase: R0.r(0, TAU), speed: 0,
      scale: o.scale || R0.r(0.88, 1.14), tame: !!o.tame, variant: o.variant || 0,
      fleeR: sp === 'rabbit' || sp === 'squirrel' ? 12 : sp === 'boar' ? 10 : sp === 'fox' ? 16 : sp === 'horse' || sp === 'horseW' || sp === 'horseB' ? 19 : sp === 'goat' ? 15 : 21,
    };
    animals.push(a);
    return a;
  }
  // 区域动物配置：[种类, 群数, 每群数量区间, 群半径]
  const ANIMAL_PLAN = {
    north: [['deer', 7, [2, 5], 8], ['fox', 5, [1, 2], 5], ['rabbit', 4, [2, 4], 5], ['squirrel', 3, [2, 3], 4], ['goat', 3, [2, 5], 7], ['boar', 2, [2, 4], 6]],
    west: [['goat', 5, [2, 6], 8], ['horse', 4, [3, 6], 11], ['rabbit', 3, [2, 4], 5], ['fox', 2, [1, 2], 5]],
    grass: [['horse', 7, [3, 7], 12], ['rabbit', 6, [2, 5], 6], ['deer', 3, [2, 5], 8], ['goat', 2, [3, 6], 8], ['fox', 2, [1, 2], 5]],
    south: [['deer', 7, [2, 5], 8], ['boar', 4, [2, 4], 6], ['rabbit', 3, [2, 4], 5], ['fox', 3, [1, 2], 5], ['squirrel', 3, [2, 3], 4]],
    inner: [['deer', 6, [2, 5], 8], ['boar', 4, [2, 4], 6], ['rabbit', 4, [2, 4], 5], ['fox', 3, [1, 2], 5], ['squirrel', 4, [2, 3], 4]],
    outer: [['deer', 4, [2, 4], 8], ['goat', 4, [2, 5], 8], ['rabbit', 3, [2, 4], 5], ['fox', 2, [1, 2], 5], ['squirrel', 2, [2, 3], 4]],
    fog: [['goat', 4, [2, 5], 8], ['boar', 3, [2, 4], 6], ['fox', 3, [1, 2], 5], ['rabbit', 2, [2, 4], 5], ['deer', 2, [2, 4], 8]],
  };
  // 4.1 聚落外圈：石灯/山门/石塔 + 郊野林带 + 草丛花卉 + 低地苇岸
  for (let si = 0; si < SITES.length; si++) {
    const S = SITES[si];
    if (!S || !isFinite(S.x) || !isFinite(S.z)) continue;
    const R = new Rand(7103 + si * 131);
    const tier = S.tier || 2, bm = biomeOf(S.region), pool = bm.pool, baseR = siteRadius(S), ringR = siteOuter(S) + 8;
    const ring = (extra) => {
      const a = R.r(0, TAU), d = ringR + (extra == null ? 20 : extra) + R.r(0, 48);
      return [S.x + Math.cos(a) * d, S.z + Math.sin(a) * d];
    };
    blockers.push([S.x, S.z, baseR * 0.92]);
    const nl = tier === 1 ? 4 : 2;
    for (let k = 0; k < nl; k++) {
      const p = ring(10 + k * 7), h = groundOk(p[0], p[1], 2.6);
      if (h == null || siteMask(p[0], p[1]) || blocked(p[0], p[1], 3)) continue;
      structures.push({ kind: 'lantern', x: p[0], y: h, z: p[1], ry: R.r(0, TAU), glow: si % 2 ? 'glowG' : 'glowB', s: 1.22 + R.r(0, 0.3) });
      blockers.push([p[0], p[1], 3]);
    }
    if (tier === 1) {
      const pa = ring(30), ha = groundOk(pa[0], pa[1], 2.6);
      if (ha != null && !siteMask(pa[0], pa[1])) {
        structures.push({ kind: 'arch', x: pa[0], y: ha, z: pa[1], ry: Math.atan2(S.x - pa[0], S.z - pa[1]), w: 6.6 + R.r(0, 1.2), h: 4.4 + R.r(0, 0.7), key: si % 3 === 0 ? 'blueGlaze' : 'redGlaze' });
        blockers.push([pa[0], pa[1], 6]);
        if (si % 2 === 0) {
          const pp = ring(42), hp = groundOk(pp[0], pp[1], 2.6);
          if (hp != null && !siteMask(pp[0], pp[1]) && !blocked(pp[0], pp[1], 4)) {
            structures.push({ kind: 'pagoda', x: pp[0], y: hp, z: pp[1], ry: R.r(-0.4, 0.4), r: 1.55, floors: 3, key: si % 4 === 0 ? 'roofR' : 'roofB' });
            blockers.push([pp[0], pp[1], 4]);
          }
        }
      }
    } else if (si % 5 === 0) {
      const ps = ring(26), hs = groundOk(ps[0], ps[1], 2.6);
      if (hs != null && !siteMask(ps[0], ps[1])) {
        structures.push({ kind: 'stele', x: ps[0], y: hs, z: ps[1], ry: Math.atan2(S.x - ps[0], S.z - ps[1]), s: 1.1 });
        blockers.push([ps[0], ps[1], 3]);
      }
    }
    // 郊野林带
    const big = S.type === '城镇' || S.type === '宗门' ? 1.35 : S.type === '村落' ? 1 : 0.85;
    const nTree = Math.round((tier === 1 ? 18 : tier === 2 ? 10 : 6) * big);
    let made = 0, tt = 0;
    while (made < nTree && tt < nTree * 5) {
      tt++;
      const p = ring(6 + R.r(0, 74));
      if (siteMask(p[0], p[1])) continue;
      const tpl = pool[Math.floor(R.r(0, pool.length)) % pool.length];
      if (addTree(p[0], p[1], tpl, R.r(0.8, 1.42))) made++;
    }
    // 林下石/蕨/灌木/树桩
    const nEnv = 10 + (tier === 1 ? 8 : 4);
    let em = 0, eg = 0;
    while (em < nEnv && eg < nEnv * 5) {
      eg++;
      const p = ring(4 + R.r(0, 62));
      if (siteMask(p[0], p[1])) continue;
      const kind = envPick(bm.env, R);
      if (addPlant(kind, p[0], p[1], kind === 'rock' ? R.r(0.8, 2.0) : R.r(0.8, 1.5), 3.4)) em++;
    }
    // 草丛
    const nG = tier === 1 ? 110 : tier === 2 ? 68 : 44;
    let gm = 0, gg = 0;
    while (gm < nG && gg < nG * 5) {
      gg++;
      const p = ring(2 + R.r(0, 52));
      if (siteMask(p[0], p[1])) continue;
      const g = R.r(0.72, 1.3);
      if (addGrass(p[0], p[1], R.r(0.78, 1.35), [bm.grassCol[0] * g, bm.grassCol[1] * g, bm.grassCol[2] * g])) gm++;
    }
    // 花卉
    const nF = tier === 1 ? 20 : tier === 2 ? 12 : 8;
    let fm = 0, fg = 0;
    while (fm < nF && fg < nF * 6) {
      fg++;
      const p = ring(2 + R.r(0, 46));
      if (siteMask(p[0], p[1])) continue;
      const hi = bm.flowerHues[Math.floor(R.r(0, bm.flowerHues.length)) % bm.flowerHues.length];
      if (addFlower(hi, p[0], p[1], R.r(0.8, 1.35))) fm++;
    }
    // 低地/港口苇岸（加密）
    const nR = S.type === '港口' ? 20 + tier * 4 : tier * 2;
    let rm = 0, rg = 0;
    while (rm < nR && rg < nR * 9) {
      rg++;
      const p = ring(0 + R.r(0, 36));
      if (addReed(p[0], p[1], R.r(0.85, 1.35))) rm++;
    }
    // 地被：低矮叶丛 / 苔藓 / 蘑菇 / 倒木
    const nCv = tier === 1 ? 28 : tier === 2 ? 18 : 12;
    let cm = 0, cg = 0;
    while (cm < nCv && cg < nCv * 5) {
      cg++;
      const p = ring(2 + R.r(0, 58));
      if (addGround('cover', p[0], p[1], R.r(0.8, 1.5), 3.4)) cm++;
    }
    const nMs = 2 + Math.floor(R.r(0, 4));
    for (let k = 0; k < nMs; k++) { const p = ring(3 + R.r(0, 50)); addGround('moss', p[0], p[1], R.r(0.9, 1.9), 3.4); }
    const nMu = 1 + Math.floor(R.r(0, 3));
    for (let k = 0; k < nMu; k++) {
      const p = ring(4 + R.r(0, 46));
      for (let j = 0; j < 3; j++) addGround('mushroom', p[0] + R.r(-1.2, 1.2), p[1] + R.r(-1.2, 1.2), R.r(0.7, 1.5), 3.4);
    }
    if (R.r(0, 1) < 0.5) { const p = ring(6 + R.r(0, 50)); addGround('log', p[0], p[1], R.r(0.85, 1.35), 3.45); }
    if (si % 3 === 0) addPlant('stump', S.x + Math.cos(si) * (ringR + 18), S.z + Math.sin(si) * (ringR + 18), R.r(0.9, 1.4), 3.4);
  }
  // 4.2 山野林簇：按区域生态成簇散布（乔灌草花苇），远离聚落与浮屿
  const REGION_BOX = {
    north: [22400, 52480, 5504, 33024], west: [11840, 17920, 11648, 22592], grass: [24640, 49920, 27392, 33984],
    south: [20544, 51968, 39104, 50816], inner: [-29952, 4288, 6208, 40768], outer: [-35328, 2688, 6464, 49216], fog: [10560, 52608, -3904, -768],
  };
  const nearSite = (x, z, pad) => {
    for (let i = 0; i < SITES.length; i++) {
      const S = SITES[i];
      if (!S || !isFinite(S.x)) continue;
      const rr = siteOuter(S) + pad, dx = x - S.x, dz = z - S.z;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  };
  for (const region in REGION_BOX) {
    const box = REGION_BOX[region], bm = biomeOf(region), pool = bm.pool, R = new Rand(9001 + region.length * 733);
    let made = 0, tries = 0;
    while (made < bm.clusters && tries < bm.clusters * 10) {
      tries++;
      const cx = R.r(box[0], box[1]), cz = R.r(box[2], box[3]);
      if (nearSite(cx, cz, 64)) continue;
      if (blocked(cx, cz, 64)) continue;
      if (groundFlat(cx, cz, 3.8, 14, 9) == null) continue;
      blockers.push([cx, cz, 44]);
      made++;
      const rad = 18 + R.r(0, 26);
      // 特色纯林：按区域权重抽取一个优势树种，簇内 ~80% 为该树种（竹/枫/松/白桦/梅…）
      let grove = -1;
      if (R.r(0, 1) < 0.62 && bm.groves && bm.groves.length) {
        let sum = 0; for (const gv of bm.groves) sum += gv[1];
        let pick = R.r(0, sum);
        for (const gv of bm.groves) { pick -= gv[1]; if (pick <= 0) { grove = gv[0]; break; } }
      }
      const nt = Math.round(R.r(bm.trees[0], bm.trees[1] + 0.999));
      for (let k = 0; k < nt; k++) {
        const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad;
        const tpl = (grove >= 0 && R.r(0, 1) < 0.82) ? grove : pool[Math.floor(R.r(0, pool.length)) % pool.length];
        addTree(cx + Math.cos(a) * d, cz + Math.sin(a) * d, tpl, R.r(0.78, 1.5), 3.8);
      }
      const ne = 3 + Math.floor(R.r(0, 4));
      for (let k = 0; k < ne; k++) {
        const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad * 0.9;
        const kind = envPick(bm.env, R);
        addPlant(kind, cx + Math.cos(a) * d, cz + Math.sin(a) * d, kind === 'rock' ? R.r(0.8, 2.2) : R.r(0.8, 1.5), 3.4);
      }
      const ng = Math.round(R.r(bm.grass[0], bm.grass[1] + 0.999));
      for (let k = 0; k < ng; k++) {
        const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad * 1.15;
        const g = R.r(0.72, 1.32);
        addGrass(cx + Math.cos(a) * d, cz + Math.sin(a) * d, R.r(0.78, 1.3), [bm.grassCol[0] * g, bm.grassCol[1] * g, bm.grassCol[2] * g], 3.5);
      }
      const nf = Math.round((typeof bm.flowers === 'number' ? bm.flowers : R.r(bm.flowers[0], bm.flowers[1] + 0.999)) * 0.72);
      for (let k = 0; k < nf; k++) {
        const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad * 0.9;
        const hi = bm.flowerHues[Math.floor(R.r(0, bm.flowerHues.length)) % bm.flowerHues.length];
        addFlower(hi, cx + Math.cos(a) * d, cz + Math.sin(a) * d, R.r(0.8, 1.3), 3.5);
      }
      if (bm.reed > 0 && R.r(0, 1) < bm.reed) {
        const nr = 8 + Math.floor(R.r(0, 12));
        for (let k = 0; k < nr; k++) {
          const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad;
          addReed(cx + Math.cos(a) * d, cz + Math.sin(a) * d, R.r(0.85, 1.35));
        }
      }
      // 林下地被：叶丛 / 苔藓 / 蘑菇 / 倒木 / 藤蔓
      const nCv = 6 + Math.floor(R.r(0, 9));
      for (let k = 0; k < nCv; k++) {
        const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad;
        addGround('cover', cx + Math.cos(a) * d, cz + Math.sin(a) * d, R.r(0.8, 1.45), 3.45);
      }
      const nMs = 1 + Math.floor(R.r(0, 4));
      for (let k = 0; k < nMs; k++) { const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad * 0.85; addGround('moss', cx + Math.cos(a) * d, cz + Math.sin(a) * d, R.r(0.9, 1.9), 3.4); }
      const nMush = bm.mush || 2;
      for (let m = 0; m < nMush; m++) {
        const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad;
        const mx = cx + Math.cos(a) * d, mz = cz + Math.sin(a) * d, mc = 2 + Math.floor(R.r(0, 3));
        for (let k = 0; k < mc; k++) addGround('mushroom', mx + R.r(-1.4, 1.4), mz + R.r(-1.4, 1.4), R.r(0.7, 1.7), 3.45);
      }
      if (R.r(0, 1) < 0.55) {
        const nl = R.r(0, 1) < 0.4 ? 2 : 1;
        for (let k = 0; k < nl; k++) { const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad * 0.8; addGround('log', cx + Math.cos(a) * d, cz + Math.sin(a) * d, R.r(0.8, 1.3), 3.45); }
      }
      if (R.r(0, 1) < (bm.vine || 0.2)) {
        const nv = 2 + Math.floor(R.r(0, 4));
        for (let k = 0; k < nv; k++) { const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad; addGround('vine', cx + Math.cos(a) * d, cz + Math.sin(a) * d, R.r(0.8, 1.35), 3.45); }
      }
      if (R.r(0, 1) < 0.25) addPlant('stump', cx + R.r(-10, 10), cz + R.r(-10, 10), R.r(0.8, 1.4), 3.4);
    }
  }
  // 4.3 岸线湿地苇塘（沿海低地）
  const seaAt = (x, z) => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      if (!isLand(x + Math.cos(a) * 96, z + Math.sin(a) * 96)) return true;
    }
    return false;
  };
  for (const region in REGION_BOX) {
    const bm = biomeOf(region), n = bm.coast || 0;
    if (!n) continue;
    const box = REGION_BOX[region], R = new Rand(5501 + region.length * 191);
    let made = 0, tries = 0;
    while (made < n && tries < n * 26) {
      tries++;
      const x = R.r(box[0], box[1]), z = R.r(box[2], box[3]);
      if (!isLand(x, z)) continue;
      const h = groundOk(x, z, 3.35);
      if (h == null || h > 9.5) continue;
      if (!seaAt(x, z)) continue;
      if (nearSite(x, z, 25)) continue;
      if (blocked(x, z, 20)) continue;
      blockers.push([x, z, 16]);
      made++;
      const cnt = 18 + Math.floor(R.r(0, 16)), a0 = R.r(0, TAU);
      for (let k = 0; k < cnt; k++) {
        const a = a0 + R.r(-1.25, 1.25), d = R.r(2, 31);
        addReed(x + Math.cos(a) * d * 0.62, z + Math.sin(a) * d * 0.62, R.r(0.85, 1.4));
      }
      const ng = 3 + Math.floor(R.r(0, 5));
      for (let k = 0; k < ng; k++) {
        const a = R.r(0, TAU), d = R.r(2, 18);
        addGrass(x + Math.cos(a) * d, z + Math.sin(a) * d, R.r(0.85, 1.3), [bm.grassCol[0], bm.grassCol[1], bm.grassCol[2]], 3.4);
      }
      if (R.r(0, 1) < 0.6) {
        for (let k = 0; k < 3; k++) addGround('cover', x + R.r(-12, 12), z + R.r(-12, 12), R.r(0.9, 1.5), 3.4);
        addGround('moss', x + R.r(-10, 10), z + R.r(-10, 10), R.r(1.0, 2.0), 3.4);
        if (R.r(0, 1) < 0.35) addGround('log', x + R.r(-14, 14), z + R.r(-14, 14), R.r(0.85, 1.3), 3.45);
      }
    }
  }
  // 4.3b 水生植物：近岸浅水荷叶 / 荷花 / 水草（太阳海面均高约 2.42m）
  const WATER_Y = 2.42;
  const waterNearLand = (x, z, r) => {
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; if (isLand(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true; }
    return false;
  };
  for (const region in REGION_BOX) {
    const bm = biomeOf(region), n = Math.round((bm.coast || 0) * 0.24);
    if (!n) continue;
    const box = REGION_BOX[region], R = new Rand(7701 + region.length * 257);
    let made = 0, tries = 0;
    while (made < n && tries < n * 30) {
      tries++;
      const x = R.r(box[0], box[1]), z = R.r(box[2], box[3]);
      if (isLand(x, z)) continue;
      if (!waterNearLand(x, z, 60)) continue;
      if (blocked(x, z, 18)) continue;
      if (nearSite(x, z, 30)) continue;
      blockers.push([x, z, 14]);
      made++;
      const np = 7 + Math.floor(R.r(0, 10)), a0 = R.r(0, TAU);
      for (let k = 0; k < np; k++) {
        const a = a0 + R.r(-1.4, 1.4), d = R.r(0.6, 7.5);
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (isLand(px, pz)) continue;
        waterPts.pad.push({ x: px, y: WATER_Y + 0.05 + R.r(0, 0.04), z: pz, ry: R.r(0, TAU), s: R.r(0.75, 1.7) });
      }
      const nl = 1 + Math.floor(R.r(0, 4));
      for (let k = 0; k < nl; k++) {
        const a = R.r(0, TAU), d = R.r(0.5, 6);
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (isLand(px, pz)) continue;
        waterPts.lotus.push({ x: px, y: WATER_Y + 0.06, z: pz, ry: R.r(0, TAU), s: R.r(0.62, 1.05) });
      }
      const nw = 6 + Math.floor(R.r(0, 10));
      for (let k = 0; k < nw; k++) {
        const a = R.r(0, TAU), d = R.r(1.5, 10);
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (isLand(px, pz)) continue;
        waterPts.wgrass.push({ x: px, y: WATER_Y - 0.35, z: pz, ry: R.r(0, TAU), s: R.r(0.7, 1.2) });
      }
    }
  }
  // 4.4 道路沿线：同区聚落最近邻连线（1.5~11km）按 ~1.05km 间距设 驿站/茶亭/马厩/货棚/界碑
  const roadSegs = [];
  {
    const seen = {};
    let made = 0;
    for (let i = 0; i < SITES.length && made < 160; i++) {
      const A = SITES[i];
      if (!A || !isFinite(A.x) || !isFinite(A.z)) continue;
      let b1d = 1e9, b1 = -1;
      for (let j = 0; j < SITES.length; j++) {
        if (i === j) continue;
        const B = SITES[j];
        if (!B || B.region !== A.region || !isFinite(B.x)) continue;
        const d = Math.hypot(B.x - A.x, B.z - A.z);
        if (d < b1d) { b1d = d; b1 = j; }
      }
      if (b1 < 0 || b1d < 1500 || b1d > 11000) continue;
      const key = Math.min(i, b1) + '-' + Math.max(i, b1);
      if (seen[key]) continue;
      seen[key] = 1;
      const B = SITES[b1];
      roadSegs.push({ A: A, B: B, key: key, d: b1d });
      const cnt = Math.max(1, Math.min(5, Math.round(b1d / 1050)));
      for (let q = 0; q < cnt && made < 160; q++) {
        const tt = (q + 0.5) / cnt;
        const x = A.x + (B.x - A.x) * tt, z = A.z + (B.z - A.z) * tt;
        if (nearSite(x, z, 76)) continue;
        if (groundFlat(x, z, 3.7, 11, 5) == null) continue;
        if (blocked(x, z, 16)) continue;
        const h = groundOk(x, z, 3.7);
        if (h == null) continue;
        blockers.push([x, z, 15]);
        const seedN = Math.abs((i * 31 + b1 * 17 + q * 13) | 0);
        const kr = seedN % 10;
        const kind = kr === 0 || kr === 5 ? 'station' : kr === 1 || kr === 4 ? 'pavilion' : kr === 2 || kr === 7 ? 'stable' : kr === 3 || kr === 8 ? 'shed' : 'stele';
        const yawRoad = Math.atan2(B.x - A.x, B.z - A.z);
        const ry = (seedN % 2 ? yawRoad + Math.PI / 2 : yawRoad) + (seedN % 5 - 2) * 0.08;
        const st = {
          kind: kind, x: x, y: h, z: z, ry: ry,
          key: seedN % 4 < 2 ? 'roofB' : 'roofG',
          glow: seedN % 3 === 0 ? 'glowG' : 'glowB',
          s: 0.9 + (seedN % 7) * 0.03,
          seedN: seedN, region: A.region,
        };
        stations.push(st);
        // 马厩/货棚配马（拴养状态：不惊逃，只在附近小范围吃草）
        if (kind === 'stable' || kind === 'shed') {
          const nH = kind === 'stable' ? 2 + (seedN % 3) : 1 + (seedN % 2);
          const cs = Math.cos(ry), sn = Math.sin(ry);
          for (let k = 0; k < nH; k++) {
            const lx = (k - (nH - 1) / 2) * 2.2 + (kind === 'shed' ? 2.2 : 0);
            const lz = kind === 'stable' ? 3.1 + (k % 2) * 1.5 : 3.8 + (k % 2) * 1.1;
            const hx = x + lx * cs + lz * sn, hz = z - lx * sn + lz * cs;
            const v = (seedN + k) % 3;
            const sp = v === 0 ? 'horse' : v === 1 ? 'horseW' : 'horseB';
            addAnimal(sp, hx, hz, { tame: true, homeR: kind === 'stable' ? 4.2 : 3.2, scale: 0.93 + ((seedN + k) % 4) * 0.03 });
          }
        }
        made++;
      }
    }
  }
  // 4.4b 清理道路沿线建筑四周的植被，避免树冠/灌木/花草遮挡亭驿或穿入屋顶
  if (stations.length) {
    const clearArr = (arr, rr) => {
      const r2 = rr * rr;
      for (let i = arr.length - 1; i >= 0; i--) {
        const it = arr[i];
        for (let j = 0; j < stations.length; j++) {
          const s = stations[j], dx = it.x - s.x, dz = it.z - s.z;
          if (dx * dx + dz * dz < r2) { arr.splice(i, 1); break; }
        }
      }
    };
    clearArr(trees, 26);
    for (const k in envPts) clearArr(envPts[k], 16);
    clearArr(groundPts.mushroom[0], 13); clearArr(groundPts.mushroom[1], 13); clearArr(groundPts.mushroom[2], 13);
    clearArr(groundPts.moss, 13); clearArr(groundPts.log, 13); clearArr(groundPts.cover, 13); clearArr(groundPts.vine, 13);
    clearArr(grassPts, 11);
    for (let fi = 0; fi < flowerPts.length; fi++) clearArr(flowerPts[fi], 11);
    clearArr(reedPts, 11);
  }
  // 4.4c 沿岸聚落/港口的海岸点：从站点外圈向各方向找陆→海交界，供鱼群与水生植物就近布置
  const siteCoasts = [];
  {
    const skipC = { 苍澜峡谷: 1, 叠霄城: 1, 枕霞谷: 1, 织烟坊: 1 };
    for (let si = 0; si < SITES.length; si++) {
      const S = SITES[si];
      if (!S || !isFinite(S.x) || !isFinite(S.z) || skipC[S.name]) continue;
      if (S.type !== '港口' && S.region !== 'outer' && S.region !== 'fog') continue;
      if (siteCoasts.length >= 44) break;
      const R = new Rand(3101 + si * 97);
      const r0 = siteOuter(S) + 6, rMax = r0 + 340;
      const want = S.type === '港口' ? 2 : 1;
      let found = 0;
      for (let k = 0; k < 16 && found < want; k++) {
        const a = R.r(0, TAU);
        let coastR = -1;
        for (let r = r0; r <= rMax; r += 10) {
          const x = S.x + Math.cos(a) * r, z = S.z + Math.sin(a) * r;
          if (!isLand(x, z)) { coastR = r; break; }
        }
        if (coastR < 0) continue;
        const off = 12 + R.r(0, 12);
        const ox = S.x + Math.cos(a) * (coastR + off), oz = S.z + Math.sin(a) * (coastR + off);
        if (isLand(ox, oz)) continue;
        if (blocked(ox, oz, 9)) continue;
        if (!waterNearLand(ox, oz, 70)) continue;
        siteCoasts.push({ x: ox, z: oz, a: a, si: si, region: S.region });
        blockers.push([ox, oz, 8]);
        found++;
      }
    }
  }
  // 4.4d 沿岸聚落/港口的近岸水生植物与鱼群（玩家在岸边即可看到荷叶、水草与游鱼）
  {
    for (let ci = 0; ci < siteCoasts.length; ci++) {
      const sc = siteCoasts[ci], R = new Rand(5101 + ci * 131 + sc.si * 7);
      const np = 6 + Math.floor(R.r(0, 6)), a0 = R.r(0, TAU);
      for (let k = 0; k < np; k++) {
        const a = a0 + R.r(-1.3, 1.3), d = R.r(0.8, 8.5);
        const px = sc.x + Math.cos(a) * d, pz = sc.z + Math.sin(a) * d;
        if (isLand(px, pz)) continue;
        waterPts.pad.push({ x: px, y: WATER_Y + 0.05 + R.r(0, 0.04), z: pz, ry: R.r(0, TAU), s: R.r(0.75, 1.7) });
      }
      const nl = 1 + Math.floor(R.r(0, 3));
      for (let k = 0; k < nl; k++) {
        const a = R.r(0, TAU), d = R.r(0.5, 6.5);
        const px = sc.x + Math.cos(a) * d, pz = sc.z + Math.sin(a) * d;
        if (isLand(px, pz)) continue;
        waterPts.lotus.push({ x: px, y: WATER_Y + 0.06, z: pz, ry: R.r(0, TAU), s: R.r(0.62, 1.05) });
      }
      const nw = 7 + Math.floor(R.r(0, 8));
      for (let k = 0; k < nw; k++) {
        const a = R.r(0, TAU), d = R.r(1.5, 10);
        const px = sc.x + Math.cos(a) * d, pz = sc.z + Math.sin(a) * d;
        if (isLand(px, pz)) continue;
        waterPts.wgrass.push({ x: px, y: WATER_Y - 0.35, z: pz, ry: R.r(0, TAU), s: R.r(0.7, 1.2) });
      }
      const ns = 1;
      for (let k = 0; k < ns; k++) {
        const a = R.r(0, TAU), d = R.r(4, 14);
        fishSchools.push({
          x: sc.x + Math.cos(a) * d, y: WATER_Y, z: sc.z + Math.sin(a) * d, r: R.r(1.7, 3.3), n: 4 + Math.floor(R.r(0, 5)),
          speed: R.r(0.45, 0.85) * (R.r(0, 1) < 0.5 ? 1 : -1), phase: R.r(0, TAU),
          color: Math.floor(R.r(0, FISH_COL.length)) % FISH_COL.length, scare: 0,
        });
      }
    }
  }
  // 4.5 海面浮屿：浮石 + 灵晶 + 光晕
  const nearCoast = (x, z, r) => {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      if (isLand(x + Math.cos(a) * r, z + Math.sin(a) * r)) return true;
    }
    return false;
  };
  for (let i = 0; i < 500 && islets.length < 13; i++) {
    const x = R0.r(-35000, 52000), z = R0.r(-3800, 49500);
    if (isLand(x, z) || nearCoast(x, z, 380)) continue;
    if (blocked(x, z, 200)) continue;
    const y0 = R0.r(22, 58), sc = R0.r(0.8, 1.35);
    blockers.push([x, z, 260]);
    islets.push({ x: x, y: y0, z: z });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + R0.r(-0.4, 0.4), d = R0.r(2, 9) * sc;
      envPts.rock.push({ x: x + Math.cos(a) * d, y: y0 - R0.r(2.5, 7), z: z + Math.sin(a) * d, ry: R0.r(0, TAU), s: R0.r(4.5, 9) * sc });
    }
    structures.push({ kind: 'crystal', x: x, y: y0 - 1.2, z: z, r: R0.r(1.1, 2.2) * sc, h: R0.r(4.5, 9) * sc, glow: 'glowB', aura: 8.5 * sc });
  }
  // 4.6 NPC 名录：按地点类型/等级配置 居民·商贩·守卫·行人·弟子·长老
  const NPC_IDS = (function () { try { return Object.keys(LOOKS); } catch (e) { return []; } })();
  const NPC_ROLE_LOOK = {
    guard: ['jianchen', 'leisun', 'lingxiao'],
    vendor: ['xingli', 'zhuguang', 'lingxi'],
    resident: ['yueying', 'lingxi', 'zhuguang', 'yanhuang'],
    wanderer: ['jianchen', 'yanhuang', 'yueying'],
    disciple: ['lingxiao', 'lingxi', 'xingli', 'yueying'],
    elder: ['lingxiao', 'zhenyue'],
    keeper: ['yanhuang', 'zhuguang', 'yueying'],
    teavendor: ['xingli', 'lingxi', 'zhuguang'],
    rest: ['yueying', 'yanhuang', 'lingxi', 'zhuguang'],
    caravan: ['jianchen', 'yanhuang', 'zhuguang'],
    patrol: ['jianchen', 'leisun', 'lingxiao'],
    stableman: ['yanhuang', 'zhuguang'],
  };
  const NPC_WARDROBE = (function () {
    const out = { guard: [], vendor: [], resident: [], wanderer: [], disciple: [], elder: [], keeper: [], teavendor: [], rest: [], caravan: [], patrol: [], stableman: [] };
    for (const role in NPC_ROLE_LOOK) {
      const ids = NPC_ROLE_LOOK[role].filter((id) => LOOKS[id]);
      out[role] = ids.length ? ids : NPC_IDS.slice(0, 4);
    }
    return out;
  })();
  const ROLE_PLAN = {
    '城镇': { 1: ['guard', 'guard', 'guard', 'vendor', 'vendor', 'vendor', 'wanderer', 'wanderer', 'resident', 'resident', 'resident', 'resident'], 2: ['guard', 'vendor', 'vendor', 'wanderer', 'resident', 'resident', 'resident', 'resident'], 3: ['guard', 'vendor', 'resident', 'resident', 'resident', 'wanderer'] },
    '村落': { 1: ['resident', 'resident', 'resident', 'resident', 'vendor', 'wanderer', 'resident'], 2: ['resident', 'resident', 'resident', 'vendor', 'wanderer'], 3: ['resident', 'resident', 'resident', 'vendor'] },
    '宗门': { 1: ['elder', 'elder', 'disciple', 'disciple', 'disciple', 'disciple', 'disciple', 'guard', 'vendor'], 2: ['elder', 'disciple', 'disciple', 'disciple', 'disciple', 'guard', 'vendor'], 3: ['elder', 'disciple', 'disciple', 'guard', 'vendor'] },
    '港口': { 1: ['guard', 'vendor', 'vendor', 'wanderer', 'wanderer', 'resident', 'resident', 'resident'], 2: ['guard', 'vendor', 'vendor', 'wanderer', 'wanderer', 'resident', 'resident', 'resident'], 3: ['guard', 'vendor', 'vendor', 'wanderer', 'resident', 'resident'] },
    '遗迹': { 1: ['guard', 'wanderer', 'wanderer'], 2: ['guard', 'wanderer', 'wanderer'], 3: ['guard', 'wanderer'] },
    '山水': { 1: ['wanderer', 'resident', 'wanderer'], 2: ['wanderer', 'resident'], 3: ['wanderer'] },
  };
  {
    const bases = {};
    for (let si = 0; si < SITES.length; si++) {
      const S = SITES[si];
      if (!S || !isFinite(S.x) || !isFinite(S.z)) continue;
      if (S.name === '苍澜峡谷' || S.name === '叠霄城' || S.name === '枕霞谷' || S.name === '织烟坊') continue;
      const R = new Rand(4201 + si * 71);
      const tier = S.tier || 2;
      const plans = ROLE_PLAN[S.type];
      const plan = (plans && (plans[tier] || plans[2])) || [];
      if (!plan.length) continue;
      const baseY = groundOk(S.x, S.z, 2.4);
      if (baseY == null) continue;
      const placedN = [];
      // NPC 分布：从聚落内圈一直铺到扩建街区外圈，玩家在入口/郊野即可遇到居民商贩
      const radIn = siteRadius(S) * 0.42, radOut = Math.max(siteOuter(S) + 26, siteRadius(S) + 34);
      for (const role of plan) {
        let x = 0, z = 0, y = null, ok = false;
        for (let k = 0; k < 16 && !ok; k++) {
          const a = R.r(0, TAU), rad = R.r(radIn, radOut);
          x = S.x + Math.cos(a) * rad; z = S.z + Math.sin(a) * rad;
          let clash = false;
          for (const q of placedN) { const dx = x - q[0], dz = z - q[1]; if (dx * dx + dz * dz < 16) { clash = true; break; } }
          if (clash) continue;
          const h = groundOk(x, z, 2.4);
          if (h == null || Math.abs(h - baseY) > 16) continue;
          y = h; ok = true;
        }
        if (!ok) continue;
        placedN.push([x, z]);
        const pl = NPC_WARDROBE[role] && NPC_WARDROBE[role].length ? NPC_WARDROBE[role] : NPC_IDS;
        const id = pl[Math.floor(R.r(0, pl.length)) % pl.length];
        if (!id) continue;
        npcs.push({
          si: si, site: S.name, role: role, id: id, skin: 0,
          x: x, y: y, z: z,
          ry: Math.atan2(S.x - x, S.z - z) + (R.r(-0.35, 0.35)),
          scale: role === 'elder' ? 1.02 : R.r(0.93, 1.06),
          group: null, model: null, anim: null, bad: false,
        });
      }
    }
  }
  // 4.7 道路沿线生活：驿卒 / 茶亭商贩与歇脚客 / 马夫 / 商队 / 巡逻；稳定马匹已在 4.4 加入
  {
    const ST_ROLES = {
      station: [['keeper', 2], ['wanderer', 1]],
      pavilion: [['teavendor', 1], ['rest', 2]],
      stable: [['stableman', 1], ['patrol', 1]],
      shed: [['caravan', 2], ['guard', 1]],
      stele: [],
    };
    const ST_SPOTS = {
      station: [[3.8, 3.8], [-3.3, 4.4], [0.2, 5.2]],
      pavilion: [[-2.6, 3.5], [2.7, 3.3], [0.3, 4.5]],
      stable: [[3.9, 2.6], [-4.2, 3.5]],
      shed: [[-2.8, 4.3], [2.6, 4.9], [0.1, 5.8]],
      stele: [[0, 4]],
    };
    const ST_NAME = { station: '驿站', pavilion: '茶亭', stable: '马厩', shed: '货棚', stele: '界碑' };
    let si2 = 0;
    for (const st of stations) {
      const roles = ST_ROLES[st.kind] || [];
      si2++;
      if (!roles.length) continue;
      const R = new Rand(9301 + (st.seedN || si2 * 13) * 37);
      const cs = Math.cos(st.ry), sn = Math.sin(st.ry);
      const local = (lx, lz) => [st.x + lx * cs + lz * sn, st.z - lx * sn + lz * cs];
      const spots = ST_SPOTS[st.kind] || [[0, 4]];
      let idx = 0;
      for (const pair of roles) {
        const role = pair[0], cnt = pair[1];
        for (let k = 0; k < cnt; k++) {
          let x = 0, z = 0, y = null, ok = false;
          for (let t = 0; t < 7 && !ok; t++) {
            const sp = spots[(idx + t) % spots.length];
            const lx = sp[0] + (t ? R.r(-2.4, 2.4) : R.r(-0.4, 0.4));
            const lz = sp[1] + (t ? R.r(-1.8, 1.8) : R.r(-0.3, 0.3));
            const p = local(lx, lz);
            const h = groundOk(p[0], p[1], 2.6);
            if (h == null) continue;
            if (Math.abs(h - st.y) > 8) continue;
            x = p[0]; z = p[1]; y = h; ok = true;
          }
          idx++;
          if (!ok) continue;
          const pl = (NPC_WARDROBE[role] && NPC_WARDROBE[role].length) ? NPC_WARDROBE[role] : NPC_IDS;
          const id = pl[Math.floor(R.r(0, pl.length)) % pl.length];
          if (!id) continue;
          npcs.push({
            si: -1, site: ST_NAME[st.kind] || '官道', role: role, id: id, skin: 0,
            x: x, y: y, z: z,
            ry: Math.atan2(st.x - x, st.z - z) + R.r(-0.45, 0.45),
            scale: R.r(0.93, 1.05),
            stationKind: st.kind,
            group: null, model: null, anim: null, bad: false,
          });
        }
      }
    }
    // 道路巡逻：每条官道 1~2 名，驻守路侧 3.5~6.5m
    for (const seg of roadSegs) {
      const R = new Rand(8801 + seg.key.length * 17 + Math.round(seg.d / 7));
      const n = seg.d > 4200 ? 2 : 1;
      const dx = seg.B.x - seg.A.x, dz = seg.B.z - seg.A.z, len = Math.hypot(dx, dz) || 1;
      const px = -dz / len, pz = dx / len;
      for (let k = 0; k < n; k++) {
        const tt = n === 1 ? R.r(0.3, 0.7) : k === 0 ? R.r(0.18, 0.4) : R.r(0.6, 0.82);
        const side = R.r(0, 1) < 0.5 ? 1 : -1, off = R.r(3.5, 6.5);
        const x = seg.A.x + dx * tt + px * side * off, z = seg.A.z + dz * tt + pz * side * off;
        if (nearSite(x, z, 30)) continue;
        const h = groundOk(x, z, 2.9);
        if (h == null) continue;
        const pl = NPC_WARDROBE.patrol;
        const id = pl[Math.floor(R.r(0, pl.length)) % pl.length];
        if (!id) continue;
        npcs.push({
          si: -1, site: '官道', role: 'patrol', id: id, skin: 0, x: x, y: h, z: z,
          ry: Math.atan2(dx, dz) + R.r(-0.25, 0.25), scale: R.r(0.94, 1.05),
          group: null, model: null, anim: null, bad: false,
        });
      }
    }
  }
  // 4.8 陆地动物：按区域成群分布（鹿/兔/狐/野猪/松鼠/山羊/野马）
  {
    for (const region in ANIMAL_PLAN) {
      const box = REGION_BOX[region], R = new Rand(6601 + region.length * 419);
      for (const cfg of ANIMAL_PLAN[region]) {
        const sp = cfg[0], herds = cfg[1], cntR = cfg[2], rad = cfg[3];
        let made = 0, tries = 0;
        while (made < herds && tries < herds * 22) {
          tries++;
          const cx = R.r(box[0], box[1]), cz = R.r(box[2], box[3]);
          if (nearSite(cx, cz, 108)) continue;
          if (blocked(cx, cz, 26)) continue;
          if (groundFlat(cx, cz, 3.55, 7, 6) == null) continue;
          blockers.push([cx, cz, 16]);
          made++;
          const n = Math.round(R.r(cntR[0], cntR[1] + 0.999));
          for (let k = 0; k < n; k++) {
            for (let att = 0; att < 6; att++) {
              const a = R.r(0, TAU), d = Math.sqrt(R.r(0, 1)) * rad;
              if (addAnimal(sp, cx + Math.cos(a) * d, cz + Math.sin(a) * d, { homeR: rad * 0.85 + 7 })) break;
            }
          }
        }
      }
    }
  }
  // 4.9 鸟类：树枝停鸟 + 地面觅食鸟（静态实例化），飞鸟群在运行时更新
  {
    const Rb = new Rand(3401);
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      if (t.tpl === 14 || t.tpl === 5) continue;
      if (Rb.r(0, 1) > 0.13) continue;
      if (birds.length >= 280) break;
      const n = Rb.r(0, 1) < 0.3 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const a = Rb.r(0, TAU), d = Rb.r(0.3, 1.2) * t.s;
        birds.push({
          x: t.x + Math.cos(a) * d, y: t.y + (2.9 + Rb.r(0, 2.1)) * t.s, z: t.z + Math.sin(a) * d,
          ry: Rb.r(0, TAU), sp: Math.floor(Rb.r(0, 3)) % 3, s: Rb.r(0.85, 1.25), kind: 0,
        });
      }
    }
    // 聚落外围地面觅食鸟
    const Rg = new Rand(3503);
    for (let si = 0; si < SITES.length && birds.length < 520; si++) {
      const S = SITES[si];
      if (!S || !isFinite(S.x) || !isFinite(S.z)) continue;
      const ringR = siteOuter(S) + 10;
      const n = 4 + Math.floor(Rg.r(0, 5));
      for (let k = 0; k < n; k++) {
        for (let att = 0; att < 5; att++) {
          const a = Rg.r(0, TAU), d = ringR + Rg.r(2, 46);
          const x = S.x + Math.cos(a) * d, z = S.z + Math.sin(a) * d;
          if (siteMask(x, z)) continue;
          const h = groundOk(x, z, 3.3);
          if (h == null) continue;
          birds.push({ x: x, y: h - 0.01, z: z, ry: Rg.r(0, TAU), sp: Math.floor(Rg.r(0, 3)) % 3, s: Rg.r(0.95, 1.35), kind: 1 });
          break;
        }
      }
    }
  }
  // 4.10 鱼群：按区域浅海分布（运行时仅在相机附近更新游动/避让）
  {
    for (const region in REGION_BOX) {
      const bm = biomeOf(region), n = Math.max(1, Math.round((bm.coast || 0) * 0.16));
      if (!bm.coast) continue;
      const box = REGION_BOX[region], R = new Rand(6401 + region.length * 283);
      let made = 0, tries = 0;
      while (made < n && tries < n * 34) {
        tries++;
        const x = R.r(box[0], box[1]), z = R.r(box[2], box[3]);
        if (isLand(x, z)) continue;
        if (!waterNearLand(x, z, 55)) continue;
        if (blocked(x, z, 8)) continue;
        made++;
        fishSchools.push({
          x: x, y: WATER_Y, z: z, r: R.r(1.8, 3.6), n: 4 + Math.floor(R.r(0, 5)),
          speed: R.r(0.45, 0.85) * (R.r(0, 1) < 0.5 ? 1 : -1), phase: R.r(0, TAU),
          color: Math.floor(R.r(0, FISH_COL.length)) % FISH_COL.length, scare: 0,
        });
      }
    }
  }
  // 5. env GLB parts
  const ENV_KIND = { rock_moss_set_01: 'rock', rock_moss_set_02: 'rock', namaqualand_boulder_02: 'rock', fern_02: 'fern', shrub_02: 'shrub', tree_stump_01: 'stump' };
  const ENV_LIST = Object.keys(ENV_KIND);
  const ENV_PARTS = [];
  let envReady = false, envLoaded = false;
  function addEnvParts(name, g) {
    const kind = ENV_KIND[name];
    const cap = kind === 'rock' ? 3 : 2;
    let used = 0;
    const sc = g.scene;
    sc.updateMatrixWorld(true);
    sc.traverse((m) => {
      if (!m.isMesh || used >= cap) return;
      used++;
      const geo = m.geometry.clone();
      for (const k of Object.keys(geo.attributes)) {
        if (['position', 'normal', 'uv'].indexOf(k) < 0) { geo.deleteAttribute(k); continue; }
        const a = geo.attributes[k], f = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let q = 0; q < a.itemSize; q++) f[i * a.itemSize + q] = a.getComponent(i, q);
        geo.setAttribute(k, new T.Float32BufferAttribute(f, a.itemSize));
      }
      geo.applyMatrix4(m.matrixWorld);
      geo.computeBoundingBox();
      const b = geo.boundingBox;
      const sz = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, b.max.y - b.min.y) || 1;
      geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      geo.scale(1 / sz, 1 / sz, 1 / sz);
      const mat = m.material && m.material.clone ? m.material.clone() : new T.MeshStandardMaterial({ color: 0x8a9490 });
      if (kind === 'fern' || kind === 'shrub') {
        mat.alphaTest = 0.38; mat.transparent = false; mat.side = T.DoubleSide; mat.depthWrite = true;
        mat.color = new T.Color(0x86a97f);
      }
      if (mat.map) mat.map.anisotropy = 8;
      ENV_PARTS.push({ kind: kind, geo: geo, mat: mat });
    });
  }
  async function tryGltf(paths, file) {
    for (const p of paths) {
      try { return await new GLTFLoaderClass().loadAsync(p + file); } catch (e) {}
    }
    return null;
  }
  async function loadEnvs() {
    if (envLoaded) return;
    envLoaded = true;
    const list = await Promise.all(ENV_LIST.map((n) => tryGltf(FALLBACK, 'env/' + n + '.glb')));
    list.forEach((g, i) => {
      if (g) addEnvParts(ENV_LIST[i], g);
      else warn('env ' + ENV_LIST[i]);
    });
    envReady = ENV_PARTS.length > 0;
  }
  let charsReady = false, charsLoading = false;
  async function loadChars() {
    if (charsLoading) return;
    charsLoading = true;
    const list = await Promise.all(CHAR_NAMES.map((n) => tryGltf(CHR_FB, n + '.glb')));
    list.forEach((g, i) => {
      if (g) A.glb[CHAR_NAMES[i]] = g;
      else warn('chr ' + CHAR_NAMES[i]);
    });
    const need = ['Male_Base', 'Female_Base', 'Male_Ranger', 'Female_Ranger', 'Male_Peasant', 'Female_Peasant', 'UAL1', 'UAL2'];
    charsReady = need.every((n) => !!A.glb[n]);
    if (charsReady) {
      try { clips(); } catch (e) { charsReady = false; warn('clips ' + ((e && e.message) || e)); }
    }
  }
  await loadEnvs();

  // 6-7. 实例化物件集合（树 / 林下 / 草丛 / 花卉 / 芦苇）：共享几何与材质，
  //      全局 InstancedMesh 按相机距离动态装卸实例（count），兼顾视距与移动端开销。
  const dummy = new T.Object3D();
  const sets = [];
  function makeSet(geo, mat, items, o) {
    if (!items.length) return null;
    o = o || {};
    const mesh = new T.InstancedMesh(geo, mat, items.length);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceMatrix.array.fill(0);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = !!o.shadow;
    mesh.receiveShadow = true;
    mesh.userData.wildKeep = true;
    if (o.color) {
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(items.length * 3), 3);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    }
    root.add(mesh);
    const rad = o.radius || 700;
    sets.push({ mesh: mesh, items: items, radius2: rad * rad, color: !!o.color });
    return mesh;
  }
  (function () {
    for (let ti = 0; ti < TPL.length; ti++) {
      const list = trees.filter((t) => t.tpl === ti);
      if (!list.length) continue;
      const tpl = TPL[ti];
      makeSet(tpl.trunkGeo, tpl.trunkMat, list, { shadow: true, radius: 950 });
      if (tpl.leafGeo && tpl.leafMat) makeSet(tpl.leafGeo, tpl.leafMat, list, { shadow: true, radius: 950 });
    }
    const kinds = {};
    for (const p of ENV_PARTS) (kinds[p.kind] = kinds[p.kind] || []).push(p);
    for (const kind in kinds) {
      const pts = envPts[kind] || [];
      const parts = kinds[kind];
      if (!pts.length) continue;
      for (let pi = 0; pi < parts.length; pi++) {
        const subset = pts.filter((q, i) => i % parts.length === pi);
        if (!subset.length) continue;
        makeSet(parts[pi].geo, parts[pi].mat, subset, { shadow: kind !== 'fern', radius: kind === 'stump' ? 480 : 620 });
      }
    }
    makeSet(geoGrass, matGrass, grassPts, { shadow: false, radius: 360, color: true });
    makeSet(geoReed, matReed, reedPts, { shadow: false, radius: 460 });
    for (let hi = 0; hi < FLOWER_GEO.length; hi++) makeSet(FLOWER_GEO[hi], matFlower, flowerPts[hi], { shadow: false, radius: 320 });
    // 地被：蘑菇（3 种伞色）/ 苔藓 / 倒木 / 叶丛 / 藤蔓
    for (let i = 0; i < GEO_MUSH.length; i++) makeSet(GEO_MUSH[i], matVC, groundPts.mushroom[i], { shadow: false, radius: 300 });
    makeSet(geoMoss, matMoss, groundPts.moss, { shadow: false, radius: 320 });
    makeSet(geoLog, matBark, groundPts.log, { shadow: true, radius: 520 });
    makeSet(geoCover, matCover, groundPts.cover, { shadow: false, radius: 340 });
    makeSet(geoVine, matVine, groundPts.vine, { shadow: false, radius: 380 });
    // 水生植物：荷叶 / 荷花 / 水草
    makeSet(geoPad, matPad, waterPts.pad, { shadow: false, radius: 440 });
    makeSet(geoWaterFlower, matFlower, waterPts.lotus, { shadow: false, radius: 440 });
    makeSet(geoReed, matReed, waterPts.wgrass, { shadow: false, radius: 460 });
    // 停枝/地面小鸟（静态实例化）
    for (let sp = 0; sp < BIRD_GEO.length; sp++) {
      const list = birds.filter((b) => b.sp === sp);
      if (list.length) makeSet(BIRD_GEO[sp], matVC, list, { shadow: false, radius: 300 });
    }
  })();
  function rebuildVisible(cx, cz) {
    for (let s = 0; s < sets.length; s++) {
      const set = sets[s], mesh = set.mesh, items = set.items, arr = mesh.instanceMatrix.array, r2 = set.radius2;
      let k = 0;
      if (set.color) {
        const ca = mesh.instanceColor.array;
        for (let i = 0; i < items.length; i++) {
          const it = items[i], dx = it.x - cx, dz = it.z - cz;
          if (dx * dx + dz * dz > r2) continue;
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, it.ry, 0);
          dummy.scale.setScalar(it.s);
          dummy.updateMatrix();
          dummy.matrix.toArray(arr, k * 16);
          const c = it.c;
          ca[k * 3] = c[0]; ca[k * 3 + 1] = c[1]; ca[k * 3 + 2] = c[2];
          k++;
        }
        if (k) mesh.instanceColor.needsUpdate = true;
      } else {
        for (let i = 0; i < items.length; i++) {
          const it = items[i], dx = it.x - cx, dz = it.z - cz;
          if (dx * dx + dz * dz > r2) continue;
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, it.ry, 0);
          dummy.scale.setScalar(it.s);
          dummy.updateMatrix();
          dummy.matrix.toArray(arr, k * 16);
          k++;
        }
      }
      mesh.count = k;
      mesh.visible = k > 0;
      if (k) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // 7.1 陆生动物：分部位实例化（身/头/腿），仅相机 ~175m 内个体激活行为并写入矩阵；
  //     远距个体不写入（count=0 不渲染），共享几何/材质。
  const ANIMAL_CFG = {
    deer: { walk: 0.9, run: 4.6, turn: 2.2 }, rabbit: { walk: 0.7, run: 4.4, turn: 4.5 }, fox: { walk: 1.1, run: 5.2, turn: 3 },
    boar: { walk: 0.8, run: 3.8, turn: 2.2 }, squirrel: { walk: 0.8, run: 3.4, turn: 4.5 }, goat: { walk: 0.75, run: 3.8, turn: 2.4 },
    horse: { walk: 1.0, run: 5.4, turn: 2 }, horseW: { walk: 1.0, run: 5.4, turn: 2 }, horseB: { walk: 1.0, run: 5.4, turn: 2 },
  };
  const animalParts = [];
  (function () {
    for (const sp of Object.keys(ANIMAL)) {
      const list = animals.filter((a) => a.sp === sp);
      if (!list.length) continue;
      const ag = ANIMAL[sp];
      const mk = (geo, shadow) => {
        const mesh = new T.InstancedMesh(geo, matVC, list.length);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.instanceMatrix.array.fill(0);
        mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false;
        mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.userData.wildKeep = true;
        root.add(mesh);
        return mesh;
      };
      animalParts.push({ sp: sp, list: list, body: mk(ag.body, true), head: mk(ag.head, true), legs: mk(ag.legs, false), k: 0, hp: ag.headPivot, lp: ag.legPivot });
    }
  })();
  const ANIM_CULL2 = 178 * 178;
  const animalStats = { active: 0 };
  const _dM1 = new T.Matrix4(), _dM2 = new T.Matrix4(), _dM3 = new T.Matrix4(), _dT = new T.Matrix4();
  const _dQ = new T.Quaternion(), _dE = new T.Euler(), _dV = new T.Vector3(), _dS = new T.Vector3();
  function updateAnimals(dt, cx, cz, px, pz) {
    if (px == null) px = cx;
    if (pz == null) pz = cz;
    let total = 0;
    for (let pi = 0; pi < animalParts.length; pi++) {
      const part = animalParts[pi], list = part.list, hp = part.hp, lp = part.lp, sp = part.sp;
      const cfg = ANIMAL_CFG[sp] || ANIMAL_CFG.horse;
      const isRabbit = sp === 'rabbit', isSquirrel = sp === 'squirrel';
      let k = 0;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        const dx = a.x - cx, dz = a.z - cz, d2 = dx * dx + dz * dz;
        if (d2 > ANIM_CULL2) continue;
        // 受惊距离按「玩家」位置判定（相机在玩家身后，按相机判定会偏迟）
        const dP = Math.hypot(a.x - px, a.z - pz);
        a.timer -= dt;
        if (a.state === 2) {
          if (a.timer <= 0) { a.state = 0; a.timer = 1.6 + Math.random() * 3; }
        } else if (a.state === 1) {
          const tdx = a.tx - a.x, tdz = a.tz - a.z, td = Math.hypot(tdx, tdz);
          if (a.timer <= 0 || td < 1.1) { a.state = 0; a.timer = 1 + Math.random() * 3; }
          else a.desYaw = Math.atan2(tdx, tdz);
        } else if (a.timer <= 0) {
          if (!a.tame && dP < a.fleeR) {
            a.state = 2; a.timer = 2.2 + Math.random() * 1.6; a.yaw = Math.atan2(a.x - px, a.z - pz);
          } else {
            a.state = 1; a.timer = 2.6 + Math.random() * 4;
            const ang = Math.random() * TAU, rr = Math.random() * a.homeR * 0.75;
            a.tx = a.homeX + Math.cos(ang) * rr; a.tz = a.homeZ + Math.sin(ang) * rr;
          }
        }
        if (!a.tame && a.state !== 2 && dP < a.fleeR * 0.72) {
          a.state = 2; a.timer = 2.4 + Math.random() * 1.5; a.yaw = Math.atan2(a.x - px, a.z - pz);
        }
        let move = 0;
        if (a.state === 2) { move = cfg.run; a.desYaw = Math.atan2(a.x - px, a.z - pz); }
        else if (a.state === 1) move = cfg.walk * (a.tame ? 0.5 : 1);
        if (move > 0) {
          let dy = a.desYaw - a.yaw;
          while (dy > Math.PI) dy -= TAU;
          while (dy < -Math.PI) dy += TAU;
          a.yaw += Math.max(-cfg.turn * dt, Math.min(cfg.turn * dt, dy));
          const nx = a.x + Math.sin(a.yaw) * move * dt, nz = a.z + Math.cos(a.yaw) * move * dt;
          const nh = groundOk(nx, nz, 3.25);
          if (nh != null && Math.abs(nh - a.homeY) < 9) { a.x = nx; a.z = nz; a.y += (nh - a.y) * Math.min(1, dt * 7); }
          else { a.yaw += 2.1; a.state = 0; a.timer = 0.7; move = 0; }
        }
        a.speed += (move - a.speed) * Math.min(1, dt * 5);
        const spd = a.speed;
        a.phase += dt * (spd > 0.05 ? (3.0 + spd * 2.4) : 0.75);
        let bob = 0, pitch = 0, legA = 0, headA = 0;
        if (isRabbit) {
          if (spd > 0.05) { const ph = a.phase * 1.8; bob = Math.abs(Math.sin(ph)) * (0.06 + spd * 0.03); pitch = Math.cos(ph) * 0.12; }
          headA = a.state === 0 ? 0.34 + Math.sin(a.phase * 0.7) * 0.12 : 0;
        } else if (isSquirrel) {
          bob = Math.abs(Math.sin(a.phase)) * 0.012; pitch = Math.sin(a.phase) * 0.06;
        } else {
          const amp = spd > 0.05 ? Math.min(0.06, 0.018 + spd * 0.018) : 0;
          const fq = spd > 2.2 ? 1.6 : 1;
          bob = Math.abs(Math.sin(a.phase * fq)) * amp;
          pitch = Math.sin(a.phase * fq) * (spd > 2.2 ? 0.07 : 0.025);
          legA = spd > 0.05 ? Math.sin(a.phase) * Math.min(0.55, 0.16 + spd * 0.16) : 0;
          headA = a.state === 0 ? 0.45 + Math.sin(a.phase * 0.55) * 0.16 : 0.05;
        }
        _dE.set(pitch, a.yaw, 0, 'YXZ'); _dQ.setFromEuler(_dE);
        _dV.set(a.x, a.y + bob, a.z); _dS.setScalar(a.scale);
        _dM1.compose(_dV, _dQ, _dS);
        part.body.setMatrixAt(k, _dM1);
        _dT.makeTranslation(hp[0], hp[1], hp[2]);
        _dM2.copy(_dM1).multiply(_dT);
        _dT.makeRotationX(headA); _dM2.multiply(_dT);
        part.head.setMatrixAt(k, _dM2);
        _dT.makeTranslation(lp[0], lp[1], lp[2]);
        _dM3.copy(_dM1).multiply(_dT);
        _dT.makeRotationX(legA); _dM3.multiply(_dT);
        part.legs.setMatrixAt(k, _dM3);
        k++;
      }
      part.k = k; total += k;
    }
    for (let pi = 0; pi < animalParts.length; pi++) {
      const part = animalParts[pi], n = part.k;
      for (const mesh of [part.body, part.head, part.legs]) {
        mesh.count = n; mesh.visible = n > 0;
        if (n) mesh.instanceMatrix.needsUpdate = true;
      }
    }
    animalStats.active = total;
  }
  // 7.2 天空鸟群：V 字/散列编队沿大圆弧巡航，拍翅由整机滚转模拟
  const flocks = [];
  (function () {
    const Rf = new Rand(4477), boxes = Object.keys(REGION_BOX).map((k) => REGION_BOX[k]);
    for (let f = 0; f < 7; f++) {
      const box = boxes[f % boxes.length];
      const cx = Rf.r(box[0], box[1]), cz = Rf.r(box[2], box[3]);
      let h0 = 20; try { h0 = H(cx, cz); } catch (e) {}
      if (!isFinite(h0)) h0 = 20;
      const n = 9 + Math.floor(Rf.r(0, 6));
      const flock = {
        cx: cx, cz: cz, cy: Math.max(46, h0) + Rf.r(30, 66), r: Rf.r(240, 520),
        speed: Rf.r(0.035, 0.07) * (Rf.r(0, 1) < 0.5 ? 1 : -1), n: n, phase: Rf.r(0, TAU), off: [], mesh: null,
        col: Rf.r(0, 1) < 0.55 ? [0.22, 0.23, 0.27] : [0.86, 0.87, 0.9],
      };
      for (let i = 0; i < n; i++) {
        const row = Math.ceil(i / 2), side = i === 0 ? 0 : (i % 2 ? 1 : -1);
        flock.off.push([side * row * 1.75 + Rf.r(-0.4, 0.4), Rf.r(-0.9, 0.9), -row * 2.15 + Rf.r(-0.5, 0.5), Rf.r(0, TAU)]);
      }
      const mesh = new T.InstancedMesh(geoFlyBird, matVC, n);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.wildKeep = true;
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      for (let i = 0; i < n; i++) { mesh.instanceColor.array[i * 3] = flock.col[0]; mesh.instanceColor.array[i * 3 + 1] = flock.col[1]; mesh.instanceColor.array[i * 3 + 2] = flock.col[2]; }
      root.add(mesh); flock.mesh = mesh; flocks.push(flock);
    }
  })();
  function updateFlocks(t, dt) {
    for (let fi = 0; fi < flocks.length; fi++) {
      const f = flocks[fi], ang = f.phase + t * f.speed;
      const bx = f.cx + Math.cos(ang) * f.r, bz = f.cz + Math.sin(ang) * f.r;
      const sgn = f.speed > 0 ? 1 : -1;
      const heading = Math.atan2(-Math.sin(ang) * sgn, Math.cos(ang) * sgn);
      const c = Math.cos(heading), s = Math.sin(heading);
      for (let i = 0; i < f.n; i++) {
        const o = f.off[i];
        const wx = bx + o[0] * c + o[2] * s, wz = bz - o[0] * s + o[2] * c;
        const flap = Math.sin(t * 7.5 + o[3]);
        _dE.set(0.08, heading, flap * 0.42, 'YXZ'); _dQ.setFromEuler(_dE);
        _dV.set(wx, f.cy + o[1] + Math.sin(t * 1.2 + o[3]) * 0.9, wz); _dS.setScalar(1.4);
        _dM1.compose(_dV, _dQ, _dS); f.mesh.setMatrixAt(i, _dM1);
      }
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // 7.3 鱼群：仅相机 ~165m 内的浅海鱼群写入矩阵，靠近 <14m 时加速并放大环游半径避让
  let fishMesh = null, fishTotal = 0;
  (function () {
    for (const s of fishSchools) fishTotal += s.n;
    if (!fishTotal) return;
    fishMesh = new T.InstancedMesh(geoFish, matFish, fishTotal);
    fishMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    fishMesh.frustumCulled = false; fishMesh.castShadow = false; fishMesh.receiveShadow = true; fishMesh.userData.wildKeep = true;
    fishMesh.count = 0; fishMesh.visible = false;
    fishMesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(fishTotal * 3), 3);
    root.add(fishMesh);
  })();
  function updateFish(dt, t, cx, cz, px, pz) {
    if (!fishMesh) return;
    if (px == null) px = cx;
    if (pz == null) pz = cz;
    let k = 0;
    for (let si = 0; si < fishSchools.length; si++) {
      const s = fishSchools[si];
      const dx = s.x - cx, dz = s.z - cz, d2 = dx * dx + dz * dz;
      if (d2 > 168 * 168) { if (s.scare > 0) s.scare = Math.max(0, s.scare - dt * 0.7); continue; }
      // 避让按「玩家」距离判定：进入环游半径外 ~12m 即开始受惊（加速、散开下沉）
      const near = Math.hypot(s.x - px, s.z - pz) < s.r + 11.5;
      s.scare += ((near ? 1 : 0) - s.scare) * Math.min(1, dt * 2.4);
      const rr = s.r * (1 + s.scare * 0.9);
      const spd = s.speed * (1 + s.scare * 2.2);
      s.phase += dt * spd;
      const col = FISH_COL[s.color], cr = ((col >> 16) & 255) / 255, cg = ((col >> 8) & 255) / 255, cb = (col & 255) / 255;
      const sgn = spd > 0 ? 1 : -1;
      for (let i = 0; i < s.n; i++) {
        const a = s.phase + (i / s.n) * TAU, rad = rr * (0.72 + 0.28 * (((i * 37) % 10) / 10));
        const fx = s.x + Math.cos(a) * rad, fz = s.z + Math.sin(a) * rad;
        const fy = s.y - 0.24 - s.scare * 0.16 + Math.sin(t * 2.1 + i * 1.7) * 0.045;
        const yaw = Math.atan2(-Math.sin(a) * sgn, Math.cos(a) * sgn);
        _dE.set(Math.sin(t * 5 + i) * 0.1, yaw, 0, 'YXZ'); _dQ.setFromEuler(_dE);
        _dV.set(fx, fy, fz); _dS.setScalar(1.55 + (i % 3) * 0.28);
        _dM1.compose(_dV, _dQ, _dS); fishMesh.setMatrixAt(k, _dM1);
        fishMesh.instanceColor.array[k * 3] = cr; fishMesh.instanceColor.array[k * 3 + 1] = cg; fishMesh.instanceColor.array[k * 3 + 2] = cb;
        k++;
      }
    }
    fishMesh.count = k; fishMesh.visible = k > 0;
    if (k) { fishMesh.instanceMatrix.needsUpdate = true; fishMesh.instanceColor.needsUpdate = true; }
  }
  // 8. structures batch（聚落郊野构筑 + 道路沿线驿站/茶亭/马厩/货棚/界碑，合并为单一批次）
  const allStructs = stations.length ? structures.concat(stations) : structures;
  if (allStructs.length) {
    try {
      const B = new Batch();
      for (const st of allStructs) {
        const m = place(st.x, st.y, st.z, st.ry || 0, st.s || 1);
        if (st.kind === 'lantern') lantern(B, m, st.glow || 'glowG');
        else if (st.kind === 'arch') arch(B, m, st.w || 6.8, st.h || 4.6, st.key || 'redGlaze');
        else if (st.kind === 'pagoda') pagoda(B, m, st.r || 1.6, st.floors || 3, st.key || 'roofR');
        else if (st.kind === 'pavilion') {
          B.add('stone', box(5.8, 0.42, 5.8, 0.06), mul(m, place(0, 0.21, 0)));
          for (const sx of [1, -1]) for (const sz of [1, -1]) column(B, mul(m, place(sx * 2.15, 0.42, sz * 2.15)), 3.0, 0.16, { key: 'lacquer' });
          roof(B, mul(m, place(0, 3.55, 0)), 6.4, 6.4, 2.1, { key: st.key || 'roofB' });
          lantern(B, mul(m, place(0, 0, 2.1)), st.glow || 'glowG');
          // 茶摊：木柜台 + 茶壶茶碗 + 两条长凳
          B.add('wood', box(1.9, 0.78, 0.72, 0.04), mul(m, place(3.45, 0.39, 0.4)));
          B.add('wood', box(2.05, 0.09, 0.84, 0.03), mul(m, place(3.45, 0.82, 0.4)));
          B.add('bronze', cyl(0.11, 0.14, 0.3, 10), mul(m, place(3.15, 1.0, 0.35)));
          B.add('bronze', cyl(0.02, 0.02, 0.22, 6), mul(m, place(3.15, 1.23, 0.35, 0, 1, 0, 0.6)), 0x7a5a34);
          for (let j = 0; j < 3; j++) B.add('marble', cyl(0.055, 0.04, 0.07, 8), mul(m, place(3.62 + j * 0.17, 0.9, 0.28 + (j % 2) * 0.2)), 0xd8d2c2);
          B.add('wood', box(1.8, 0.12, 0.4, 0.03), mul(m, place(-1.2, 0.58, 3.25)));
          B.add('wood', box(0.24, 0.5, 0.36, 0.03), mul(m, place(-1.9, 0.25, 3.25)));
          B.add('wood', box(0.24, 0.5, 0.36, 0.03), mul(m, place(-0.5, 0.25, 3.25)));
        } else if (st.kind === 'station') {
          hall(B, m, 6.8, 5.0, st.glow === 'glowG' ? 'blueGlaze' : 'redGlaze', st.glow || 'glowG', 1);
          lantern(B, mul(m, place(3.7, 0, 5.8)), st.glow || 'glowG');
          // 驿前：拴马桩 + 长凳 + 水槽 + 灯杆
          B.add('wood', cyl(0.11, 0.14, 1.25, 7), mul(m, place(-3.4, 0.62, 4.4)));
          B.add('wood', box(3.4, 0.1, 0.1, 0.03), mul(m, place(-1.8, 1.05, 4.4)));
          B.add('wood', cyl(0.1, 0.13, 1.05, 7), mul(m, place(-0.2, 0.52, 4.4)));
          B.add('stone', box(2.2, 0.42, 0.52, 0.05), mul(m, place(-3.5, 0.21, 3.5)));
          B.add('stone', box(2.2, 0.36, 0.62, 0.05), mul(m, place(3.5, 0.18, 3.4)));
          B.add('wood', cyl(0.1, 0.14, 3.4, 7), mul(m, place(-4.4, 1.7, -0.6)));
          lantern(B, mul(m, place(-4.4, 3.4, -0.6)), st.glow || 'glowG');
        } else if (st.kind === 'stable') {
          // 马厩：石台 + 木柱草棚 + 隔栏 + 水槽草料 + 拴马栏
          B.add('stone', box(6.8, 0.26, 4.8, 0.06), mul(m, place(0, 0.13, 0)));
          for (const sx of [-3.05, 0, 3.05]) for (const sz of [-2.05, 2.05]) B.add('wood', cyl(0.13, 0.16, 2.9, 8), mul(m, place(sx, 1.55, sz)));
          B.add('wood', box(6.5, 2.3, 0.14, 0.04), mul(m, place(0, 1.35, -2.06)));
          for (const sx of [-1.55, 1.55]) B.add('wood', box(0.12, 2.1, 3.6, 0.04), mul(m, place(sx, 1.25, -0.25)));
          roof(B, mul(m, place(0, 3.0, 0)), 7.5, 5.5, 1.9, { key: st.key || 'roofB' });
          // 水槽
          B.add('wood', box(2.6, 0.46, 0.62, 0.05), mul(m, place(0.8, 0.4, 3.55)));
          B.add('marble', box(2.3, 0.06, 0.42, 0.02), mul(m, place(0.8, 0.64, 3.55)), 0x6a9ab0);
          // 草料堆
          B.add('wood', box(1.7, 0.62, 1.0, 0.08), mul(m, place(-3.9, 0.32, 2.3)), 0xc9a45a);
          B.add('wood', box(1.3, 0.5, 0.85, 0.08), mul(m, place(-3.8, 0.82, 2.35)), 0xd6b56a);
          // 拴马栏
          for (const sx of [-2.3, 2.3]) B.add('wood', cyl(0.09, 0.11, 1.15, 6), mul(m, place(sx, 0.58, 4.55)));
          B.add('wood', box(4.9, 0.09, 0.09, 0.03), mul(m, place(0, 1.02, 4.55)));
          lantern(B, mul(m, place(3.4, 0.5, 3.0)), st.glow || 'glowG');
        } else if (st.kind === 'shed') {
          // 货棚：石台 + 六柱敞棚 + 成堆货箱/麻袋/木桶 + 独轮车
          B.add('stone', box(7.2, 0.24, 5.2, 0.06), mul(m, place(0, 0.12, 0)));
          for (const sx of [-3.25, 0, 3.25]) for (const sz of [-2.25, 2.25]) B.add('wood', cyl(0.14, 0.17, 2.85, 8), mul(m, place(sx, 1.55, sz)));
          B.add('wood', box(7.0, 0.16, 0.16, 0.04), mul(m, place(0, 2.85, -2.25)));
          B.add('wood', box(7.0, 0.16, 0.16, 0.04), mul(m, place(0, 2.85, 2.25)));
          roof(B, mul(m, place(0, 2.98, 0)), 8.0, 6.0, 1.9, { key: st.key === 'roofB' ? 'roofG' : 'roofB' });
          // 货箱堆
          const crates = [[-2.7, 0.24, -1.5, 1.1, 0.95, 1.0, 0], [-2.55, 1.18, -1.45, 0.92, 0.86, 0.88, 0.2], [-1.5, 0.24, -1.8, 0.95, 0.8, 0.9, 0.1], [-3.0, 0.24, -0.35, 0.95, 0.78, 0.9, -0.12], [2.6, 0.24, -1.6, 1.15, 1.0, 1.05, 0.05], [2.75, 1.22, -1.55, 0.9, 0.82, 0.86, -0.18]];
          for (let ci = 0; ci < crates.length; ci++) {
            const c2 = crates[ci];
            B.add('wood', box(c2[3], c2[4], c2[5], 0.04), mul(m, place(c2[0], c2[1], c2[2], c2[6])), ci % 2 ? 0xcaa878 : 0xb98f5e);
          }
          // 麻袋堆
          for (let sj = 0; sj < 4; sj++) B.add('sand', box(0.72, 0.42, 0.5, 0.16), mul(m, place(0.6 + (sj % 2) * 0.5, 0.45 + (sj > 1 ? 0.4 : 0), 0.4 + (sj % 2) * 0.38, 0.12 * sj)), 0xc9b48a);
          // 木桶
          for (let bj = 0; bj < 3; bj++) B.add('wood', cyl(0.3, 0.34, 0.78, 10), mul(m, place(2.4 + bj * 0.5, 0.56, 1.25 + (bj % 2) * 0.36)), 0x9a7448);
          // 独轮车
          B.add('wood', box(1.4, 0.1, 0.7, 0.03), mul(m, place(-1.4, 0.72, 1.45, 0.25)));
          B.add('wood', cyl(0.34, 0.34, 0.1, 12), mul(m, place(-1.95, 0.36, 1.02, 0, 1, 0, Math.PI / 2)), 0x6a5034);
          B.add('wood', box(0.08, 0.1, 1.3, 0.03), mul(m, place(-0.78, 0.72, 1.68, 0.25)));
          lantern(B, mul(m, place(3.55, 0.5, 2.7)), st.glow || 'glowG');
        } else if (st.kind === 'stele') {
          column(B, m, 3.1, 0.34, { key: 'marble' });
          B.add('crysB', crystalGeo(0.34, 1.1), mul(m, place(0, 3.2, 0)));
        } else if (st.kind === 'crystal') {
          B.add('crysB', crystalGeo(st.r || 1.2, st.h || 4), m);
          aureole(B, place(st.x, st.y + 1.0, st.z), st.glow || 'glowB', st.aura || 5);
        }
      }
      const grp = B.build({ cast: true, recv: true });
      grp.name = 'wildStructures';
      grp.userData.wildKeep = true;
      root.add(grp);
    } catch (e) { warn('batch ' + ((e && e.message) || e)); }
  }
  // 9. NPC：按角色/地点分级 LOD —— 最近至多 10 位实例化完整角色模型，远处隐藏并回收；
  //    角色资源（几何/皮肤/服装画布贴图）按 角色×肤色 在 heroAssets 内共享缓存。
  const npcStats = { spawned: 0, failed: 0, disposed: 0 };
  const NPC_NEAR2 = 130 * 130, NPC_FAR2 = 180 * 180, NPC_MAX_ACTIVE = 10, NPC_CACHE_MAX = 26, NPC_ANIM2 = 62 * 62;
  let activeNpcs = [];
  let spawnBudget = 0, spawnAcc = 0, npcScanAcc = 0;
  function spawnNpc(n) {
    if (n.bad || n.group) return !!n.group;
    try {
      const mdl = new HeroModel(n.id, n.skin, { shadow: true });
      if (mdl.a && mdl.a.s && !mdl.a.av) {
        const src = mdl.a.s, rest = {};
        for (let i = 0; i < src.names.length; i++) rest[src.names[i]] = src.rest[i];
        mdl.a.av = { names: src.names, rest: rest };
      }
      mdl.showcase = true;
      const anim = new Animator(mdl);
      mdl.group.position.set(n.x, n.y, n.z);
      mdl.group.rotation.y = n.ry;
      if (n.scale) mdl.group.scale.setScalar(n.scale);
      root.add(mdl.group);
      n.model = mdl;
      n.anim = anim;
      n.group = mdl.group;
      npcStats.spawned++;
    } catch (e) {
      n.bad = true;
      npcStats.failed++;
      warn('npc ' + n.id + ' ' + ((e && e.message) || e));
    }
    return !!n.group;
  }
  function disposeNpc(n) {
    try {
      if (n.model && n.model.dispose) n.model.dispose();
      else if (n.group && n.group.parent) n.group.parent.remove(n.group);
    } catch (e) {}
    n.group = n.model = n.anim = null;
  }
  function scanNpcs(cx, cz) {
    const near = [];
    let cached = 0;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (n.bad) continue;
      if (n.group) cached++;
      const dx = n.x - cx, dz = n.z - cz, d2 = dx * dx + dz * dz;
      if (d2 <= NPC_FAR2) near.push({ d2: d2, n: n });
    }
    near.sort((a, b) => a.d2 - b.d2);
    const chosen = [];
    for (let i = 0; i < near.length && chosen.length < NPC_MAX_ACTIVE; i++) {
      if (near[i].d2 <= NPC_NEAR2) chosen.push(near[i].n);
    }
    const keep = new Set(chosen);
    const hidden = [];
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (n.group && !keep.has(n)) hidden.push(n);
    }
    if (cached > NPC_CACHE_MAX) {
      hidden.sort((a, b) => (((b.x - cx) * (b.x - cx) + (b.z - cz) * (b.z - cz)) - ((a.x - cx) * (a.x - cx) + (a.z - cz) * (a.z - cz))));
      let need = cached - NPC_CACHE_MAX;
      for (let i = 0; i < hidden.length && need > 0; i++, need--) {
        if (hidden[i].group) { disposeNpc(hidden[i]); npcStats.disposed++; }
      }
    }
    for (let i = 0; i < hidden.length; i++) if (hidden[i].group) hidden[i].group.visible = false;
    activeNpcs = [];
    for (let i = 0; i < chosen.length; i++) {
      const n = chosen[i];
      if (!n.group) {
        if (spawnBudget <= 0) continue;
        spawnBudget--;
        if (!spawnNpc(n)) continue;
      }
      n.group.visible = true;
      activeNpcs.push(n);
    }
  }
  function updateNpcs(dt, cx, cz) {
    if (!charsReady) { activeNpcs = []; return; }
    spawnAcc += dt;
    if (spawnBudget < 2 && spawnAcc >= 0.22) { spawnAcc = 0; spawnBudget = Math.min(2, spawnBudget + 1); }
    npcScanAcc += dt;
    if (npcScanAcc >= 0.28) { npcScanAcc = 0; scanNpcs(cx, cz); }
    for (let i = 0; i < activeNpcs.length; i++) {
      const n = activeNpcs[i];
      if (!n.group) continue;
      const dx = n.x - cx, dz = n.z - cz;
      if (dx * dx + dz * dz > NPC_ANIM2) continue;
      try {
        n.anim.update(dt, 0, 4);
        n.model.motion(dt, 0, 0, n.ry);
      } catch (e) {
        n.bad = true;
        npcStats.failed++;
        if (n.group) n.group.visible = false;
        warn('npcupd ' + ((e && e.message) || e));
      }
    }
  }
  const state = { time: 0 };
  let lastCx = 1e9, lastCz = 1e9, lastVis = -1e9;
  function update(dt, camPos, playerPos) {
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    state.time += dt;
    try { shared.time.value = state.time; } catch (e) {}
    const cx = camPos ? camPos.x : 0, cz = camPos ? camPos.z : 0;
    const px = playerPos && isFinite(playerPos.x) ? playerPos.x : cx, pz = playerPos && isFinite(playerPos.z) ? playerPos.z : cz;
    const mvx = cx - lastCx, mvz = cz - lastCz;
    if (!isFinite(mvx) || !isFinite(mvz) || mvx * mvx + mvz * mvz > 105 * 105 || state.time - lastVis > 6) {
      lastCx = cx; lastCz = cz; lastVis = state.time;
      try { rebuildVisible(cx, cz); } catch (e) { warn('vis ' + ((e && e.message) || e)); }
    }
    try { updateFlocks(state.time, dt); } catch (e) { warn('flock ' + ((e && e.message) || e)); }
    try { updateAnimals(dt, cx, cz, px, pz); } catch (e) { warn('animal ' + ((e && e.message) || e)); }
    try { updateFish(dt, state.time, cx, cz, px, pz); } catch (e) { warn('fish ' + ((e && e.message) || e)); }
    updateNpcs(dt, cx, cz);
  }
  function stats() {
    const roles = {};
    for (let i = 0; i < npcs.length; i++) roles[npcs[i].role] = (roles[npcs[i].role] || 0) + 1;
    const stKinds = {};
    for (let i = 0; i < stations.length; i++) stKinds[stations[i].kind] = (stKinds[stations[i].kind] || 0) + 1;
    const anSp = {};
    for (let i = 0; i < animals.length; i++) anSp[animals[i].sp] = (anSp[animals[i].sp] || 0) + 1;
    const treeSp = new Array(TPL.length).fill(0);
    for (let i = 0; i < trees.length; i++) treeSp[trees[i].tpl] = (treeSp[trees[i].tpl] || 0) + 1;
    let visSets = 0, activeInst = 0, nFlowers = 0, nMush = 0, nSky = 0;
    for (let i = 0; i < sets.length; i++) if (sets[i].mesh.count) visSets++;
    for (let i = 0; i < activeNpcs.length; i++) if (activeNpcs[i].group) activeInst++;
    for (let i = 0; i < flowerPts.length; i++) nFlowers += flowerPts[i].length;
    for (let i = 0; i < groundPts.mushroom.length; i++) nMush += groundPts.mushroom[i].length;
    for (let i = 0; i < flocks.length; i++) nSky += flocks[i].n;
    return {
      trees: trees.length, treeSpecies: treeSp,
      grass: grassPts.length,
      flowers: nFlowers, flowerKinds: flowerPts.filter((a) => a.length > 0).length,
      reeds: reedPts.length,
      rocks: envPts.rock.length, ferns: envPts.fern.length, shrubs: envPts.shrub.length, stumps: envPts.stump.length,
      mushrooms: nMush, moss: groundPts.moss.length, logs: groundPts.log.length, cover: groundPts.cover.length, vines: groundPts.vine.length,
      waterPads: waterPts.pad.length, lotus: waterPts.lotus.length, waterGrass: waterPts.wgrass.length,
      animals: animals.length, animalSpecies: anSp, animalActive: animalStats.active,
      birds: birds.length, flocks: flocks.length, skyBirds: nSky,
      fishSchools: fishSchools.length, fish: fishTotal, fishActive: fishMesh ? fishMesh.count : 0,
      structures: structures.length, stations: stations.length, stationKinds: stKinds, islets: islets.length,
      npcs: npcs.length, npcRoles: roles,
      npcActive: activeInst, npcSpawned: npcStats.spawned, npcFailed: npcStats.failed, npcDisposed: npcStats.disposed,
      visibleSets: visSets, envReady: envReady, charsReady: charsReady,
      warn: WARN.slice(0, 6),
    };
  }
  function dispose() {
    for (let i = 0; i < npcs.length; i++) if (npcs[i].group) disposeNpc(npcs[i]);
    root.traverse((o) => {
      if ((o.isMesh || o.isInstancedMesh) && o.geometry) o.geometry.dispose();
    });
    root.removeFromParent();
  }
  loadChars().catch(() => {});
  return {
    root: root, update: update, stats: stats, dispose: dispose, state: state, npcs: npcs, trees: trees, sets: sets,
    stations: stations, rebuild: rebuildVisible, animals: animals, birds: birds, flocks: flocks, fishSchools: fishSchools,
    animalParts: animalParts, groundPts: groundPts, waterPts: waterPts, flowerPts: flowerPts,
    land: isLand, height: H,
  };
}

  return await buildWilds(T, opts, { base, GLTFLoaderClass, REM });
}
